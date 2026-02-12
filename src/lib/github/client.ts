import { createSign } from 'node:crypto';

import { getGithubConfig, type GithubConfig } from './config';

export type GithubRepositoryRef = {
  owner: string;
  name: string;
};

export type GithubInstallationRepository = {
  id: number;
  owner: string;
  name: string;
  defaultBranch: string;
};

export type GithubClient = {
  listChangedFiles: (input: {
    repository: GithubRepositoryRef;
    baseSha: string;
    headSha: string;
  }) => Promise<string[]>;
  getFileContent: (input: {
    repository: GithubRepositoryRef;
    path: string;
    ref: string;
  }) => Promise<string>;
  createBranch: (input: {
    repository: GithubRepositoryRef;
    branch: string;
    baseBranch: string;
  }) => Promise<void>;
  upsertFile: (input: {
    repository: GithubRepositoryRef;
    branch: string;
    path: string;
    content: string;
    message: string;
  }) => Promise<void>;
  createPullRequest: (input: {
    repository: GithubRepositoryRef;
    headBranch: string;
    baseBranch: string;
    title: string;
    body: string;
  }) => Promise<{ number: number; url: string }>;
  listInstallationRepositories: (input: {
    installationId: number | bigint;
  }) => Promise<GithubInstallationRepository[]>;
};

type CreateGithubClientOptions = {
  fetchFn?: typeof fetch;
  config?: GithubConfig;
  now?: () => Date;
  createAppJwtFn?: (config: GithubConfig, now: Date) => string;
};

type GithubRequestResult = {
  status: number;
  data: any;
};

function toBase64Url(value: string): string {
  return Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function createAppJwt(config: GithubConfig, now: Date): string {
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const iat = Math.floor(now.getTime() / 1000) - 30;
  const exp = iat + 9 * 60;
  const payload = toBase64Url(JSON.stringify({ iat, exp, iss: config.appId }));
  const unsigned = `${header}.${payload}`;

  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(config.privateKey, 'base64url');
  return `${unsigned}.${signature}`;
}

function encodeRepoPath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function createGithubClient(options: CreateGithubClientOptions = {}): GithubClient {
  const fetchFn = options.fetchFn ?? fetch;
  const now = options.now ?? (() => new Date());
  const config = options.config ?? getGithubConfig();
  const createAppJwtFn = options.createAppJwtFn ?? createAppJwt;
  const installationTokenCache = new Map<string, { token: string; expiresAt: Date }>();
  const baseUrl = 'https://api.github.com';

  async function requestJson(
    url: string,
    init: RequestInit,
    authToken: string
  ): Promise<GithubRequestResult> {
    const response = await fetchFn(url, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${authToken}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.headers || {})
      }
    });

    let data: any = {};
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text();
      data = text.length > 0 ? text : {};
    }

    return {
      status: response.status,
      data
    };
  }

  async function getInstallationTokenById(installationId: number): Promise<string> {
    const cacheKey = `installation:${installationId}`;
    const cached = installationTokenCache.get(cacheKey);
    if (cached && cached.expiresAt.getTime() > now().getTime() + 30_000) {
      return cached.token;
    }

    const appJwt = createAppJwtFn(config, now());

    const tokenResponse = await requestJson(
      `${baseUrl}/app/installations/${installationId}/access_tokens`,
      { method: 'POST' },
      appJwt
    );

    if (tokenResponse.status >= 400) {
      throw new Error(`GitHub installation token request failed: ${tokenResponse.status}`);
    }

    const token = tokenResponse.data?.token;
    const expiresAt = tokenResponse.data?.expires_at
      ? new Date(tokenResponse.data.expires_at)
      : new Date(now().getTime() + 10 * 60 * 1000);

    if (typeof token !== 'string' || token.length === 0) {
      throw new Error('GitHub installation token request failed: missing token');
    }

    installationTokenCache.set(cacheKey, {
      token,
      expiresAt
    });

    return token;
  }

  async function getInstallationToken(repository: GithubRepositoryRef): Promise<string> {
    const appJwt = createAppJwtFn(config, now());

    const installationResponse = await requestJson(
      `${baseUrl}/repos/${repository.owner}/${repository.name}/installation`,
      { method: 'GET' },
      appJwt
    );

    if (installationResponse.status >= 400) {
      throw new Error(`GitHub installation lookup failed: ${installationResponse.status}`);
    }

    const installationId = installationResponse.data?.id;
    if (typeof installationId !== 'number') {
      throw new Error('GitHub installation lookup failed: missing installation id');
    }

    return getInstallationTokenById(installationId);
  }

  return {
    async listChangedFiles(input) {
      const token = await getInstallationToken(input.repository);
      const response = await requestJson(
        `${baseUrl}/repos/${input.repository.owner}/${input.repository.name}/compare/${input.baseSha}...${input.headSha}`,
        { method: 'GET' },
        token
      );

      if (response.status >= 400) {
        throw new Error(`GitHub compare API failed: ${response.status}`);
      }

      const files = Array.isArray(response.data?.files) ? response.data.files : [];
      return files
        .map((file: any) => file?.filename)
        .filter((filename: unknown): filename is string => typeof filename === 'string');
    },
    async getFileContent(input) {
      const token = await getInstallationToken(input.repository);
      const response = await requestJson(
        `${baseUrl}/repos/${input.repository.owner}/${input.repository.name}/contents/${encodeRepoPath(input.path)}?ref=${encodeURIComponent(input.ref)}`,
        { method: 'GET' },
        token
      );

      if (response.status >= 400) {
        throw new Error(`GitHub get file content failed: ${response.status}`);
      }

      const encoded = (response.data?.content || '').replace(/\n/g, '');
      if (typeof encoded !== 'string' || encoded.length === 0) {
        throw new Error('GitHub get file content failed: missing content');
      }

      return Buffer.from(encoded, 'base64').toString('utf8');
    },
    async createBranch(input) {
      const token = await getInstallationToken(input.repository);
      const refResponse = await requestJson(
        `${baseUrl}/repos/${input.repository.owner}/${input.repository.name}/git/ref/heads/${encodeURIComponent(input.baseBranch)}`,
        { method: 'GET' },
        token
      );

      if (refResponse.status >= 400) {
        throw new Error(`GitHub get branch ref failed: ${refResponse.status}`);
      }

      const baseSha = refResponse.data?.object?.sha;
      if (typeof baseSha !== 'string' || baseSha.length === 0) {
        throw new Error('GitHub get branch ref failed: missing sha');
      }

      const createRefResponse = await requestJson(
        `${baseUrl}/repos/${input.repository.owner}/${input.repository.name}/git/refs`,
        {
          method: 'POST',
          body: JSON.stringify({
            ref: `refs/heads/${input.branch}`,
            sha: baseSha
          })
        },
        token
      );

      if (createRefResponse.status >= 400 && createRefResponse.status !== 422) {
        throw new Error(`GitHub create branch failed: ${createRefResponse.status}`);
      }
    },
    async upsertFile(input) {
      const token = await getInstallationToken(input.repository);

      const existingResponse = await requestJson(
        `${baseUrl}/repos/${input.repository.owner}/${input.repository.name}/contents/${encodeRepoPath(input.path)}?ref=${encodeURIComponent(input.branch)}`,
        { method: 'GET' },
        token
      );

      const existingSha =
        existingResponse.status === 200 && typeof existingResponse.data?.sha === 'string'
          ? existingResponse.data.sha
          : undefined;

      const updateResponse = await requestJson(
        `${baseUrl}/repos/${input.repository.owner}/${input.repository.name}/contents/${encodeRepoPath(input.path)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            message: input.message,
            content: Buffer.from(input.content, 'utf8').toString('base64'),
            branch: input.branch,
            ...(existingSha ? { sha: existingSha } : {})
          })
        },
        token
      );

      if (updateResponse.status >= 400) {
        throw new Error(`GitHub upsert file failed: ${updateResponse.status}`);
      }
    },
    async createPullRequest(input) {
      const token = await getInstallationToken(input.repository);
      const response = await requestJson(
        `${baseUrl}/repos/${input.repository.owner}/${input.repository.name}/pulls`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: input.title,
            body: input.body,
            head: input.headBranch,
            base: input.baseBranch
          })
        },
        token
      );

      if (response.status >= 400) {
        throw new Error(`GitHub create pull request failed: ${response.status}`);
      }

      return {
        number: response.data?.number ?? 0,
        url: response.data?.html_url ?? ''
      };
    },
    async listInstallationRepositories(input) {
      const installationId =
        typeof input.installationId === 'bigint' ? Number(input.installationId) : input.installationId;

      if (!Number.isFinite(installationId) || installationId <= 0) {
        throw new Error('GitHub installation repositories failed: invalid installation id');
      }

      const token = await getInstallationTokenById(installationId);
      const response = await requestJson(`${baseUrl}/installation/repositories`, { method: 'GET' }, token);

      if (response.status >= 400) {
        throw new Error(`GitHub list installation repositories failed: ${response.status}`);
      }

      const repositories = Array.isArray(response.data?.repositories) ? response.data.repositories : [];
      return repositories
        .map((repository: any) => ({
          id: repository?.id,
          owner: repository?.owner?.login,
          name: repository?.name,
          defaultBranch: repository?.default_branch
        }))
        .filter(
          (repository: any): repository is GithubInstallationRepository =>
            typeof repository.id === 'number' &&
            typeof repository.owner === 'string' &&
            repository.owner.length > 0 &&
            typeof repository.name === 'string' &&
            repository.name.length > 0 &&
            typeof repository.defaultBranch === 'string' &&
            repository.defaultBranch.length > 0
        );
    }
  };
}
