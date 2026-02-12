export type GithubRepositoryRef = {
  owner: string;
  name: string;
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
};

export function createGithubClient(): GithubClient {
  return {
    async listChangedFiles() {
      return [];
    },
    async getFileContent() {
      throw new Error('GitHub client getFileContent is not implemented yet');
    },
    async createBranch() {
      return;
    },
    async upsertFile() {
      return;
    },
    async createPullRequest() {
      return { number: 0, url: '' };
    }
  };
}
