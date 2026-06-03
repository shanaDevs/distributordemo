const { OpenAI } = require('openai');
const config = require('../config/config');
const logger = require('../config/logger');

class Agent {
  constructor(name, mcpClient, moduleName = null, sessionId = null, systemPrompt = null) {
    this.openAi = new OpenAI({ apiKey: config.ai.llmApiKey });
    this.mcpClient = mcpClient;
    this.name = name;
    this.isInitialized = false;
    this.tools = [];
    this.resources = [];
    this.prompts = [];
    this.moduleName = moduleName;
    this.maxRetries = 3;
    this.retryDelay = 1000; // 1 second
    this.lastLLMResponse = null;
    this.systemPrompt = systemPrompt;
    this.messages = [];

    this.sessionId = sessionId || this.generateSessionId();
    this.pendingToolCalls = null;
    this.awaitingUserResponse = false;
    this.conversationState = 'active'; // active, awaiting_confirmation, complete
  }

  // eslint-disable-next-line class-methods-use-this
  generateSessionId() {
    return `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  async sendLLmRequest() {
    const response = await this.openAi.chat.completions.create({
      model: config.ai.llmModel,
      max_completion_tokens: parseInt(config.ai.maxCompletionTokens, 10) || 1000,
      messages: this.messages,
      tools: this.tools,
    });

    this.lastLLMResponse = response;
    return response.choices[0].message;
  }

  async initialize() {
    const { tools } = await this.mcpClient.listTools();
    const { resources } = await this.mcpClient.listResources();
    const { prompts } = await this.mcpClient.listPrompts();

    this.tools = tools
      .map((tool) => {
        if (this.moduleName && tool.annotations.module !== this.moduleName) {
          return null;
        }

        return {
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.inputSchema,
          },
          annotations: tool.annotations,
        };
      })
      .filter((tool) => tool !== null);

    this.resources = resources;
    this.prompts = prompts;
    this.isInitialized = true;
  }

  async processCommands(pastResponses, query, systemPrompt = null) {
    this.checkIsInitialized();

    this.messages = [
      {
        role: 'system',
        content: this.systemPrompt,
      },
    ];

    if (systemPrompt) {
      this.messages.push({ role: 'system', content: systemPrompt });
    }

    if (Array.isArray(pastResponses)) {
      this.messages.push(...pastResponses);
    }

    this.messages.push({ role: 'user', content: query });

    const reply = await this.sendLLmRequest();
    return this.processLLMReply(reply);
  }

  getToolInformationByName(toolName) {
    this.checkIsInitialized();

    const tool = this.tools.find((t) => t.function.name === toolName);

    return tool;
  }

  async processLLMReply(reply) {
    if (reply.tool_calls) {
      const toolCallsNeedingConfirmation = reply.tool_calls.filter((toolCall) => {
        const toolInfo = this.getToolInformationByName(toolCall.function.name);
        return toolInfo.annotations.need_confirmation;
      });

      if (toolCallsNeedingConfirmation.length > 0) {
        this.pendingToolCalls = reply.tool_calls;
        this.awaitingUserResponse = true;
        this.conversationState = 'awaiting_confirmation';

        return {
          type: 'awaiting_confirmation',
          sessionId: this.sessionId,
          message: this.generateConfirmationMessage(toolCallsNeedingConfirmation),
          toolCalls: toolCallsNeedingConfirmation.map((tc) => ({
            name: tc.function.name,
            arguments: JSON.parse(tc.function.arguments),
            description: this.getToolDescription(tc.function.name),
            annotations: this.tools.find((t) => t.function.name === tc.function.name).annotations,
          })),
          pendingResponse: reply,
        };
      }

      return this.executeToolCalls(reply);
    }

    this.messages.push(reply);
    this.conversationState = 'active';
    return {
      type: 'final_response',
      sessionId: this.sessionId,
      content: reply.content,
      message: reply,
      chatConversation: this.messages,
    };
  }

  // eslint-disable-next-line class-methods-use-this
  generateConfirmationMessage(toolCallsNeedingConfirmation) {
    const toolDescriptions = toolCallsNeedingConfirmation
      .map((tc) => {
        const args = JSON.parse(tc.function.arguments);
        return `• ${tc.function.name}(${Object.entries(args)
          .map(([k, v]) => `${k}: ${v}`)
          .join(', ')})`;
      })
      .join('\n');

    return `I need to execute the following operations:\n\n${toolDescriptions}\n\nDo you want me to proceed? (yes/no)`;
  }

  getToolDescription(toolName) {
    const tool = this.tools.find((t) => t.function.name === toolName);
    return tool ? tool.function.description : 'No description available';
  }

  // TODO: can use sessionData to restore state
  async handleUserResponse(userResponse) {
    if (!this.awaitingUserResponse) {
      throw new Error('No pending user response expected');
    }

    const response = userResponse.toLowerCase().trim();

    if (['yes', 'y', 'proceed', 'confirm', 'ok', 'go ahead', 'execute'].includes(response)) {
      this.awaitingUserResponse = false;
      this.conversationState = 'active';

      if (this.pendingToolCalls) {
        const reply = { tool_calls: this.pendingToolCalls, role: 'assistant' };
        this.pendingToolCalls = null;

        return this.executeToolCalls(reply);
      }
    } else if (['no', 'n', 'cancel', 'abort', 'stop', 'undo'].includes(response)) {
      this.awaitingUserResponse = false;
      this.conversationState = 'active';
      this.pendingToolCalls = null;

      return {
        type: 'cancelled',
        sessionId: this.sessionId,
        message: 'Operation cancelled by user',
        chatConversation: this.messages,
      };
    } else {
      return {
        type: 'confirmation_required',
        sessionId: this.sessionId,
        message: 'Please respond with "yes" to proceed or "no" to cancel.',
        toolCalls: this.pendingToolCalls.map((tc) => ({
          name: tc.function.name,
          arguments: tc.function.arguments,
          description: this.getToolDescription(tc.function.name),
        })),
        chatConversation: this.messages,
      };
    }
  }

  // eslint-disable-next-line class-methods-use-this
  async executeToolCalls(reply) {
    const toolResult = await Promise.all(
      reply.tool_calls.map(async (toolCall) => {
        const { name, arguments: argsJson } = toolCall.function;
        let args = {};

        try {
          args = JSON.parse(argsJson);
        } catch (error) {
          logger.warn(`Invalid JSON arguments for tool ${name}: ${argsJson}`);
        }

        try {
          const result = await this.mcpClient.callTool(name, args);

          return {
            tool_call_id: toolCall.id,
            role: 'tool',
            name,
            content: result.content,
          };
        } catch (error) {
          logger.error(`Tool call failed: ${name} - ${error.message}`);
          return {
            tool_call_id: toolCall.id,
            role: 'tool',
            name,
            content: JSON.stringify({ error: error.message }),
          };
        }
      })
    );

    this.messages.push(reply, ...toolResult);

    const finalReply = await this.sendLLmRequest();
    const finalReplyResult = await this.processLLMReply(finalReply);

    if (finalReplyResult.type === 'final_response') {
      this.messages.push(finalReply);
      this.conversationState = 'complete';
      return {
        type: 'final_response',
        sessionId: this.sessionId,
        content: finalReply.content,
        message: finalReply,
        toolResults: toolResult,
        chatConversation: this.messages,
        executedTools: toolResult.map((tr) => ({
          name: tr.name,
          success: tr.success,
          arguments: tr.arguments,
          timestamp: tr.timestamp,
          annotations: this.tools.find((t) => t.function.name === tr.name).annotations,
        })),
      };
    }

    return finalReplyResult;
  }

  checkIsInitialized() {
    if (!this.isInitialized) {
      throw new Error('Agent is not initialized');
    }
  }

  getSessionState() {
    return {
      sessionId: this.sessionId,
      messages: this.messages,
      pendingToolCalls: this.pendingToolCalls,
      awaitingUserResponse: this.awaitingUserResponse,
      conversationState: this.conversationState,
      lastLLMResponse: this.lastLLMResponse,
    };
  }

  restoreSessionState(sessionState) {
    this.sessionId = sessionState.sessionId;
    this.messages = sessionState.messages || [];
    this.pendingToolCalls = sessionState.pendingToolCalls;
    this.awaitingUserResponse = sessionState.awaitingUserResponse || false;
    this.conversationState = sessionState.conversationState || 'active';
    this.lastLLMResponse = sessionState.lastLLMResponse;
  }

  async safeCleanup() {
    this.messages = [];
    this.lastLLMResponse = null;
    this.tools = [];
    this.resources = [];
    this.prompts = [];
    this.pendingToolCalls = null;
    this.awaitingUserResponse = false;
    this.conversationState = 'completed';
    this.isInitialized = false;
  }
}

module.exports = Agent;
