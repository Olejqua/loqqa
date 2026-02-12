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
};

export function createGithubClient(): GithubClient {
  return {
    async listChangedFiles() {
      return [];
    },
    async getFileContent() {
      throw new Error('GitHub client getFileContent is not implemented yet');
    }
  };
}
