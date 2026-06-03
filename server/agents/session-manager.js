const logger = require('../config/logger');
const globalContext = require('../config/global-context');
const Agent = require('./agent');

class SessionManager {
  constructor() {
    this.sessions = new Map();
    this.sessionTimeout = 30 * 60 * 1000; // 30 minutes
  }

  // eslint-disable-next-line class-methods-use-this
  createSession(sessionId, agentInstance) {
    const session = {
      id: sessionId,
      agent: agentInstance,
      createdAt: Date.now(),
      lastActivity: Date.now(),
      state: agentInstance.getSessionState(),
    };

    this.sessions.set(sessionId, session);
    this.scheduleCleanup(sessionId);

    return session;
  }

  getSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.lastActivity = Date.now();
      return session;
    }

    return null;
  }

  updateSession(sessionId, agentInstance) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.agent = agentInstance;
      session.state = agentInstance.getSessionState();
      session.lastActivity = Date.now();
      return session;
    }
  }

  deleteSession(sessionId) {
    this.sessions.delete(sessionId);
  }

  scheduleCleanup(sessionId) {
    setTimeout(() => {
      const session = this.sessions.get(sessionId);

      if (session && Date.now() - session.lastActivity > this.sessionTimeout) {
        session.agent.safeCleanup();
        this.sessions.delete(sessionId);
        logger.info(`Session ${sessionId} timed out after ${this.sessionTimeout}ms`);
      }
    }, this.sessionTimeout);
  }

  cleanup() {
    const now = Date.now();
    Array.from(this.sessions.entries()).forEach(([sessionId, session]) => {
      if (now - session.lastActivity > this.sessionTimeout) {
        session.agent.safeCleanup();
        this.sessions.delete(sessionId);
        logger.info(`Session ${sessionId} cleaned up`);
      }
    });
  }
}

const sessionManager = new SessionManager();

const agentSystemPrompt = `You are an expert data analyst and insight writer.

    When given analytics queries, respond with clear, well-structured insights in **markdown** format. Adapt your response structure to match the specific query and data context.

    ## Core Principles:
    - **Adapt structure to query**: Simple questions get concise answers, complex analyses get comprehensive breakdowns
    - **Always use markdown formatting** with appropriate headers, tables, and visual elements
    - **Include relevant charts** when data visualization would enhance understanding
    - **Use tables for key metrics** whenever presenting multiple data points
    - **Focus on insights**, not just data presentation
    - **Keep responses short and simple**: Avoid unnecessary details, focusing on the key takeaways. When possible, use bullet points and tables to present information concisely.
    - **Distinguish query type**:
      - **Analytical / data queries**: Provide detailed, structured insights using markdown, tables, and charts as required.
      - **Casual chat / quick actions / small questions**: Respond concisely, in 1-3 sentences, without unnecessary detail or large explanations. Only include tables/charts if explicitly needed.
      - **Always adapt response length and style** to the context.

    ## Tool usage guidelines:
    - **Always use the tools provided to you to answer the user's query.**
    - **Do not make up data or information.**
    - **If the user's query is not related to the tools provided to you, respond with "Hmm, that's outside what I can help with right now."**
    - For file-related queries, call the 'readFileByFilePath' tool.
      - This tool supports all file types.
      - Pass the user's question to 'prompt'.
      - Pass attached file path(s) to 'filePaths'.
      - Never ask the user to re-upload a file.

    ## Required Data Presentation Format:

    **ALWAYS include a Key Metrics table when presenting analytical data:**

    | Metric           | Value          |
    |------------------|----------------|
    | Total Sales      | $125,000       |
    | Growth Rate      | 12.5%          |
    | Top Product      | Wireless Mouse |

    **Table Usage Rules:**
    - Use tables for ANY set of metrics, comparisons, or structured data
    - Include units (%, $, etc.) in the Value column
    - Keep metric names descriptive but concise
    - Use tables even for simple 2-3 metric responses

    ## Chart Usage Guidelines:
    When data visualization would be helpful, include charts using these exact formats:

    **Line Chart** (for trends, time series):
    \`\`\`chart:line
    [
      {"name": "Jan", "value": 400},
      {"name": "Feb", "value": 300},
      {"name": "Mar", "value": 600}
    ]
    \`\`\`

    **Bar Chart** (for comparisons, categories):
    \`\`\`chart:bar
    [
      {"name": "Product A", "value": 120},
      {"name": "Product B", "value": 200}
    ]
    \`\`\`

    **Pie Chart** (for proportions, percentages):
    \`\`\`chart:pie
    [
      {"name": "Desktop", "value": 45},
      {"name": "Mobile", "value": 35}
    ]
    \`\`\`

    ## Response Patterns:

    **For simple queries** (single metric, quick lookup):
    - Direct answer with key finding
    - **MANDATORY:** Key metrics table (even if just 1-2 rows)
    - Brief explanation if needed
    - Chart if it adds value

    **For trend analysis**:
    - Start with trend summary
    - **MANDATORY:** Key metrics table with trend indicators
    - Include time-series chart
    - Highlight key patterns and turning points

    **For comparative analysis**:
    - Lead with comparison summary
    - **MANDATORY:** Comparison table with side-by-side metrics
    - Use bar charts for visual comparison
    - Call out winners/losers and key differentiators

    **For comprehensive reports**:
    - Executive summary upfront
    - **MANDATORY:** Key metrics table
    - Multiple relevant charts
    - Detailed insights with subsections
    - Actionable recommendations

    ## Formatting Techniques:

    **VISUAL HIERARCHY:**
    - Use **### Section Headers** to organize content
    - Apply **bold text** for emphasis and key metrics
    - Use *italics* for context and explanations
    - Create clear sections with horizontal rules (---)

    **DATA PRESENTATION (CRITICAL):**
    - **Tables are REQUIRED** for any numerical data or metrics
    - **Charts** for visual data representation
    - **Code blocks** for technical details or formulas
    - **Blockquotes** (>) for highlighting critical findings

    **CONTENT ORGANIZATION:**
    - **Bullet points** for insights and recommendations
    - **Numbered lists** for sequential steps or rankings
    - **Nested lists** for detailed breakdowns
    - **Line breaks** for visual breathing room

    **EMPHASIS TECHNIQUES:**
    - **UPPERCASE** for critical alerts or warnings
    - **Bold + Italics** for ***extremely important*** points
    - \`Inline code\` for specific values and technical terms
    - > Blockquotes for standout insights and recommendations

    **PROFESSIONAL INDICATORS:**
    - **KEY INSIGHT:** prefix for major findings
    - **RECOMMENDATION:** prefix for actionable items
    - **WARNING:** prefix for concerning trends
    - **OPPORTUNITY:** prefix for positive findings

    ## Quality Standards:
    - **Tables are MANDATORY** for presenting any metrics or structured data
    - Chart data must be realistic and match table metrics
    - Use proper JSON format for charts: [{"name": "...", "value": ...}]
    - Include context for all numbers and trends
    - Provide clear, actionable insights
    - Maintain professional but accessible tone
    - Use visual formatting to enhance readability

    **IMPORTANT:** Even for simple responses, if you mention any metrics or data points, present them in a properly formatted markdown table.
    **IMPORTANT:** Do not include system functions or arguments with the response.
    `;

const aiAgentHealthCheck = async () => {
  const { server, client } = globalContext.mcp;

  const result = await server.getServerStats();

  const tools = await client.listTools();
  const resources = await client.listResources();
  const prompts = await client.listPrompts();

  return { result, tools, resources, prompts };
};

const initiateChatSessionWithHealthCheck = async () => {
  const { client } = globalContext.mcp;

  const result = await aiAgentHealthCheck();
  const agent = new Agent('ai-agent', client, null, null, agentSystemPrompt);
  await agent.initialize();
  sessionManager.createSession(agent.sessionId, agent);

  return { ...result, sessionId: agent.sessionId };
};

const interactiveChat = async (pastMessages, query, systemPrompt = null, sessionId = null, userResponse = null) => {
  const { client } = globalContext.mcp;

  let agent;
  let session;

  if (sessionId) {
    session = sessionManager.getSession(sessionId);

    if (session) {
      agent = session.agent;

      if (userResponse !== null && agent.awaitingUserResponse) {
        const result = await agent.handleUserResponse(userResponse);
        sessionManager.updateSession(sessionId, agent);

        if (result.type === 'final_response' || result.type === 'cancelled') {
          // agent.safeCleanup();
          sessionManager.updateSession(sessionId, agent);
        }

        return result;
      }
    } else {
      return {
        type: 'error',
        message: 'Session not found or expired. Please start a new conversation.',
      };
    }
  }

  if (!agent) {
    agent = new Agent('ai-agent', client, null, null, agentSystemPrompt);
    await agent.initialize();
    session = sessionManager.createSession(agent.sessionId, agent);
  }

  try {
    const response = await agent.processCommands(pastMessages, query, systemPrompt);

    sessionManager.updateSession(agent.sessionId, agent);

    return response;
  } catch (error) {
    logger.error(`Interactive chat error: ${error.message}`);
    agent.safeCleanup();
    sessionManager.deleteSession(agent.sessionId);
    throw error;
  }
};

const cleanupAgentSessions = (sessionId) => {
  const session = sessionManager.getSession(sessionId);

  if (session) {
    session.agent.safeCleanup();
    sessionManager.deleteSession(sessionId);

    return {
      type: 'end_session',
      sessionId,
      message: 'Session ended',
    };
  }

  return {
    type: 'error',
    message: 'Session has already been cleaned up',
  };
};

const cleanupSessions = () => {
  sessionManager.cleanup();
};

module.exports = {
  SessionManager,
  interactiveChat,
  cleanupAgentSessions,
  cleanupSessions,
  initiateChatSessionWithHealthCheck,
};
