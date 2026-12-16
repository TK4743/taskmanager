import { isNativeCapacitorApp } from './capacitorDetect';

export const DEFAULT_PRODUCTION_NODES = Object.freeze([
  'https://it-taskmanager.vercel.app',
  'https://taskmanagervsbec.vercel.app',
] as const);

export interface ApiNodeMetrics {
  url: string;
  failures: number;
  cooldownUntil: number;
  lastLatencyMs: number | null;
  lastStatus: number | null;
  totalSuccess: number;
  totalFailures: number;
}

export interface ApiLoadBalancerSnapshot {
  enabled: boolean;
  nodes: ApiNodeMetrics[];
  stickyNode: string | null;
  stickyUntil: number;
  totalRequests: number;
  totalFailovers: number;
}

export interface ApiLoadBalancerOptions {
  nodes?: readonly string[];
  fetchImpl?: typeof fetch;
  now?: () => number;
  cooldownMs?: number;
  stickyWriteMs?: number;
  timeoutMs?: number;
  enabled?: boolean;
}

const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const SAFE_PRE_APP_FAILOVER_STATUSES = new Set([429, 502, 503]);
const IDEMPOTENT_FAILOVER_STATUSES = new Set([429, 500, 502, 503, 504]);

export function parseApiNodes(raw?: string | readonly string[]): string[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(',')
      : [];

  const normalized: string[] = [];
  for (const item of items) {
    const clean = String(item || '').trim().replace(/\/+$/, '');
    if (!clean || !/^https?:\/\//i.test(clean)) continue;
    if (!normalized.includes(clean)) normalized.push(clean);
  }
  return normalized.length > 0 ? normalized : [...DEFAULT_PRODUCTION_NODES];
}

export function shouldEnableLoadBalancer(
  hostname?: string,
  hasCustomEnvNodes = false,
  isNativeApp = false
): boolean {
  if (hasCustomEnvNodes || isNativeApp) return true;
  if (!hostname) return false;
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('192.168.') ||
    host.startsWith('10.')
  ) {
    return false;
  }
  return (
    DEFAULT_PRODUCTION_NODES.some((node) => {
      try {
        return new URL(node).hostname.toLowerCase() === host;
      } catch {
        return false;
      }
    }) || host.endsWith('.vercel.app')
  );
}

export function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/') || pathname === '/health';
}

export function shouldRetryStatus(method: string, status: number): boolean {
  const upper = method.toUpperCase();
  if (IDEMPOTENT_METHODS.has(upper)) {
    return IDEMPOTENT_FAILOVER_STATUSES.has(status);
  }
  return SAFE_PRE_APP_FAILOVER_STATUSES.has(status);
}

export function createApiLoadBalancer(options: ApiLoadBalancerOptions = {}) {
  const nodes = parseApiNodes(options.nodes);
  const rawFetch: typeof fetch =
    options.fetchImpl ||
    ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
  const now = options.now || (() => Date.now());
  const cooldownMs = options.cooldownMs ?? 30_000;
  const stickyWriteMs = options.stickyWriteMs ?? 30_000;
  const timeoutMs = options.timeoutMs ?? 25_000;
  const enabled = options.enabled ?? true;

  const nodeState = new Map<string, ApiNodeMetrics>();
  for (const url of nodes) {
    nodeState.set(url, {
      url,
      failures: 0,
      cooldownUntil: 0,
      lastLatencyMs: null,
      lastStatus: null,
      totalSuccess: 0,
      totalFailures: 0,
    });
  }

  let rrIndex = 0;
  let stickyNode: string | null = null;
  let stickyUntil = 0;
  let totalRequests = 0;
  let totalFailovers = 0;

  function resolveApiSuffix(input: RequestInfo | URL): string | null {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;

    if (!rawUrl) return null;

    if (rawUrl.startsWith('/')) {
      const pathOnly = rawUrl.split(/[?#]/)[0];
      return isApiPath(pathOnly) ? rawUrl : null;
    }

    try {
      const baseOrigin =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : nodes[0];
      const parsed = new URL(rawUrl, baseOrigin);
      if (!isApiPath(parsed.pathname)) return null;

      const matchesNode = nodes.includes(parsed.origin);
      const matchesWindow =
        typeof window !== 'undefined' &&
        window.location?.origin &&
        parsed.origin === window.location.origin;

      if (!matchesNode && !matchesWindow) return null;
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return null;
    }
  }

  function selectCandidateNodes(): string[] {
    const ts = now();
    const healthy: string[] = [];
    const cooled: ApiNodeMetrics[] = [];

    for (let i = 0; i < nodes.length; i++) {
      const idx = (rrIndex + i) % nodes.length;
      const candidate = nodes[idx];
      const state = nodeState.get(candidate)!;
      if (state.cooldownUntil <= ts) {
        healthy.push(candidate);
      } else {
        cooled.push(state);
      }
    }

    rrIndex = (rrIndex + 1) % nodes.length;
    cooled.sort((a, b) => a.cooldownUntil - b.cooldownUntil);

    let ordered = [...healthy, ...cooled.map((c) => c.url)];

    // Maintain 30s read-your-own-writes affinity toward the node that handled a mutation,
    // while still failing over cleanly to the secondary node if it becomes unhealthy.
    if (stickyNode && ts < stickyUntil) {
      const stickyMetrics = nodeState.get(stickyNode);
      if (stickyMetrics && stickyMetrics.cooldownUntil <= ts) {
        ordered = [stickyNode, ...ordered.filter((n) => n !== stickyNode)];
      }
    }

    return ordered;
  }

  function markSuccess(node: string, method: string, status: number, elapsedMs: number) {
    const state = nodeState.get(node);
    if (state) {
      state.failures = 0;
      state.cooldownUntil = 0;
      state.lastLatencyMs = elapsedMs;
      state.lastStatus = status;
      state.totalSuccess += 1;
    }
    if (!IDEMPOTENT_METHODS.has(method.toUpperCase()) && status >= 200 && status < 400) {
      stickyNode = node;
      stickyUntil = now() + stickyWriteMs;
    }
  }

  function markFailure(node: string, status: number | null, elapsedMs: number) {
    const state = nodeState.get(node);
    if (state) {
      state.failures += 1;
      state.cooldownUntil = now() + cooldownMs;
      state.lastLatencyMs = elapsedMs;
      state.lastStatus = status;
      state.totalFailures += 1;
    }
  }

  function buildAttemptRequest(
    input: RequestInfo | URL,
    init: RequestInit | undefined,
    targetUrl: string,
    signal?: AbortSignal
  ): [RequestInfo | URL, RequestInit | undefined] {
    if (typeof input === 'string' || input instanceof URL) {
      const nextInit: RequestInit = init ? { ...init } : {};
      if (signal) nextInit.signal = signal;
      return [targetUrl, nextInit];
    }

    const reqClone = input.clone();
    const clonedReq = new Request(targetUrl, {
      method: reqClone.method,
      headers: reqClone.headers,
      body: reqClone.body,
      mode: 'cors',
      credentials: reqClone.credentials,
      cache: reqClone.cache,
      redirect: reqClone.redirect,
      referrerPolicy: reqClone.referrerPolicy,
      signal: signal || init?.signal || reqClone.signal,
    });
    return [clonedReq, undefined];
  }

  async function balancedFetch(
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> {
    if (!enabled) {
      return rawFetch(input, init);
    }

    const apiSuffix = resolveApiSuffix(input);
    if (!apiSuffix) {
      return rawFetch(input, init);
    }

    const method = (
      init?.method ||
      (typeof input === 'object' && !(input instanceof URL) ? input.method : 'GET')
    ).toUpperCase();
    const callerSignal =
      init?.signal ||
      (typeof input === 'object' && !(input instanceof URL) ? input.signal : undefined);

    if (callerSignal?.aborted) {
      throw callerSignal.reason ?? new DOMException('The operation was aborted.', 'AbortError');
    }

    totalRequests += 1;
    const candidates = selectCandidateNodes();
    const isStreamRequest = apiSuffix.startsWith('/api/stream/');
    let lastError: unknown = null;
    let lastResponse: Response | null = null;

    for (let idx = 0; idx < candidates.length; idx++) {
      const node = candidates[idx];
      const targetUrl = `${node}${apiSuffix}`;
      const isLastCandidate = idx === candidates.length - 1;

      let timeoutController: AbortController | null = null;
      let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
      let timedOut = false;
      let attemptSignal = callerSignal;

      const onCallerAbort = () => timeoutController?.abort();

      if (!isStreamRequest && !init?.keepalive && timeoutMs > 0) {
        timeoutController = new AbortController();
        attemptSignal = timeoutController.signal;
        if (callerSignal) {
          callerSignal.addEventListener('abort', onCallerAbort, { once: true });
        }
        timeoutHandle = setTimeout(() => {
          timedOut = true;
          timeoutController?.abort();
        }, timeoutMs);
      }

      const startedAt = now();
      try {
        const [attemptInput, attemptInit] = buildAttemptRequest(
          input,
          init,
          targetUrl,
          attemptSignal
        );
        const res = await rawFetch(attemptInput, attemptInit);
        const elapsed = Math.max(0, now() - startedAt);

        if (!isLastCandidate && shouldRetryStatus(method, res.status)) {
          markFailure(node, res.status, elapsed);
          totalFailovers += 1;
          lastResponse = res;
          // Drain/cancel body to release connection cleanly before failing over
          res.body?.cancel?.().catch(() => {});
          continue;
        }

        if (shouldRetryStatus(method, res.status)) {
          markFailure(node, res.status, elapsed);
        } else {
          markSuccess(node, method, res.status, elapsed);
        }
        return res;
      } catch (err) {
        const elapsed = Math.max(0, now() - startedAt);
        if (callerSignal?.aborted && !timedOut) {
          throw err;
        }
        markFailure(node, null, elapsed);
        lastError = err;
        if (!isLastCandidate) {
          totalFailovers += 1;
          continue;
        }
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        if (callerSignal && timeoutController) {
          callerSignal.removeEventListener('abort', onCallerAbort);
        }
      }
    }

    if (lastResponse) return lastResponse;
    throw lastError instanceof Error
      ? lastError
      : new Error('All production backend load-balancer nodes are unreachable');
  }

  function getSnapshot(): ApiLoadBalancerSnapshot {
    return {
      enabled,
      nodes: nodes.map((url) => ({ ...nodeState.get(url)! })),
      stickyNode,
      stickyUntil,
      totalRequests,
      totalFailovers,
    };
  }

  return {
    nodes,
    fetch: balancedFetch,
    getSnapshot,
    resolveApiSuffix,
  };
}

let activeBalancer: ReturnType<typeof createApiLoadBalancer> | null = null;
let fetchInstalled = false;

export function installApiLoadBalancer(): ReturnType<typeof createApiLoadBalancer> | null {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return null;
  }
  if (fetchInstalled && activeBalancer) {
    return activeBalancer;
  }

  const rawEnvNodes = (import.meta as any)?.env?.VITE_API_NODES as string | undefined;
  const hasCustomNodes = Boolean(rawEnvNodes && rawEnvNodes.trim().length > 0);
  const enabled = shouldEnableLoadBalancer(
    window.location.hostname,
    hasCustomNodes,
    isNativeCapacitorApp()
  );

  if (!enabled) {
    return null;
  }

  const nodes = parseApiNodes(rawEnvNodes);
  const nativeFetch = window.fetch.bind(window);
  activeBalancer = createApiLoadBalancer({
    nodes,
    fetchImpl: nativeFetch,
    enabled: true,
  });

  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    activeBalancer!.fetch(input, init)) as typeof fetch;

  (window as any).__IT_VAULT_LB__ = {
    getSnapshot: () => activeBalancer!.getSnapshot(),
    nodes: activeBalancer.nodes,
  };

  fetchInstalled = true;
  return activeBalancer;
}

export function getApiLoadBalancerState(): ApiLoadBalancerSnapshot | null {
  return activeBalancer ? activeBalancer.getSnapshot() : null;
}
