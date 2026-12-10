const { createAgent } = require('@violoop-ai/agent-sdk');
const { createChatCompletionsModel, openai } = require('@violoop-ai/agent-sdk/providers');

function chatModels() {
  const atlas = process.env.AGENT_BASE_URL && new URL(process.env.AGENT_BASE_URL).origin === 'https://api.atlascloud.ai';
  const defaults = atlas
    ? ['deepseek-ai/deepseek-v4.1-flash', 'deepseek-ai/deepseek-v3.2']
    : ['gpt-4.1-mini', 'gpt-4.1'];
  return [...new Set([process.env.AGENT_MODEL || defaults[0], ...defaults])];
}

function configuredModel(model = chatModels()[0]) {
  if (!process.env.AGENT_API_KEY) {
    throw Object.assign(new Error('请先在服务端配置 AGENT_API_KEY。'), { status: 503 });
  }
  const endpoint = process.env.AGENT_BASE_URL && new URL(process.env.AGENT_BASE_URL);
  if (endpoint?.origin === 'https://api.atlascloud.ai') {
    if (endpoint.pathname === '/') endpoint.pathname = '/v1';
    return createChatCompletionsModel({
      apiKey: process.env.AGENT_API_KEY,
      baseURL: endpoint.href,
      outputTokenField: 'max_tokens',
      route: {
        key: 'atlascloud/' + model, provider: 'atlascloud', channel: 'default', model,
        protocol: 'chat_completions', contextWindow: 1048576, maxOutputTokens: 131072,
        capabilities: { images: false, files: false, tools: true, structuredOutput: false },
      },
    });
  }
  return openai(model, {
    apiKey: process.env.AGENT_API_KEY,
    baseURL: process.env.AGENT_BASE_URL || undefined,
    protocol: 'chat_completions',
  });
}

// One business action owns its agent, caller identity and in-memory session.
async function runBusinessAgent(definition, { input, userId, context = {}, model, signal, sessionId, onEvent, limits, timeoutMs = 0 }) {
  if (!userId) throw Object.assign(new Error('请先登录'), { status: 401 });
  const signals = [signal, timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : null].filter(Boolean);
  const agent = createAgent({
    ...definition,
    model: model || configuredModel(),
    principal: { principalKey: String(userId), scopeKey: definition.id },
  });
  try {
    const options = {
      context,
      sessionId,
      ...(limits ? { limits } : {}),
      signal: signals.length ? (signals.length > 1 ? AbortSignal.any(signals) : signals[0]) : undefined,
    };
    let result;
    if (onEvent) {
      const handle = await agent.send({ ...options, input });
      async function streamEvents() {
        for await (const event of handle.events) await onEvent(event.payload);
      }
      [result] = await Promise.all([handle.result, streamEvents()]);
    } else {
      result = await agent.generate(input, options);
    }
    if (result.outcome.kind !== 'completed') {
      throw new Error('Agent execution did not complete', { cause: result.outcome });
    }
    return result;
  } finally {
    await agent.close();
  }
}

module.exports = { runBusinessAgent, configuredModel, chatModels };
