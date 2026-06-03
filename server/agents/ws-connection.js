const { interactiveChat, cleanupAgentSessions, initiateChatSessionWithHealthCheck } = require('./session-manager');

const WebSocketAgentConnection = (wss) => {
  wss.on('connection', (ws) => {
    let currentSessionId = null;

    initiateChatSessionWithHealthCheck()
      .then((result) => {
        currentSessionId = result.sessionId;
        ws.send(
          JSON.stringify({
            type: 'health_check',
            result,
            status: 'success',
            message: 'Agent health check successful',
          })
        );
      })
      .catch((error) => {
        ws.send(
          JSON.stringify({
            type: 'error',
            message: 'Failed to get agent health check',
            error: error.message,
          })
        );
      });

    ws.on('message', async (data) => {
      try {
        const { pastMessages, type, query: message, sessionId, userResponse } = JSON.parse(data);

        if (type === 'chat') {
          const result = await interactiveChat(pastMessages, message, null, sessionId, userResponse);

          if (result.sessionId) {
            currentSessionId = result.sessionId;
          }

          ws.send(JSON.stringify(result));
        } else if (type === 'close') {
          const result = await cleanupAgentSessions(currentSessionId);
          ws.send(JSON.stringify(result));

          if (result.type === 'end_session' || result.type === 'cancelled') {
            currentSessionId = null;
          }
        }
      } catch (error) {
        ws.send(
          JSON.stringify({
            type: 'error',
            message: 'Failed to process message',
            error: error.message,
          })
        );
      }
    });
  });
};

module.exports = WebSocketAgentConnection;
