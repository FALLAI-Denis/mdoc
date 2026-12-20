import { spawn } from "child_process";

export interface GitResult {
    stdout: string;
    stderr: string;
    exitCode: number | null;
    signal: NodeJS.Signals | null;
}

/// Runs a git command in the given working directory and returns its result.
export function execGit(cwd: string, args: string[]): Promise<GitResult> {
    return new Promise((resolve, reject) => {
        const gitProcess = spawn("git", args, {
            cwd,
            stdio: [undefined, 'pipe', 'pipe']
        });
        let stdout = "";
        let stderr = "";
        gitProcess.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
        gitProcess.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
        gitProcess.on('exit', (exitCode, signal) => {
            resolve({ stdout, stderr, exitCode, signal });
        });
        gitProcess.on('error', (err) => {
            reject(err);
        });
    });
}

/// Clones a remote repository into `dest` (which must not exist yet).
/// `cwd` is the parent directory of `dest`. Optionally checks out `branch`.
export async function cloneRepo(cwd: string, remoteUrl: string, dest: string, branch?: string): Promise<void> {
    const args: string[] = ["clone"];
    if (branch) {
        args.push("--branch", branch);
    }
    args.push(remoteUrl, dest);
    const res = await execGit(cwd, args);
    if (res.exitCode !== 0) {
        throw new Error(res.stderr.trim() || `git clone failed with exit code ${res.exitCode}`);
    }
}

/// Lists the branches available on a remote repository (without cloning it).
export async function lsRemoteHeads(remoteUrl: string): Promise<string[]> {
    const res = await execGit(process.cwd(), ["ls-remote", "--heads", remoteUrl]);
    if (res.exitCode !== 0) {
        throw new Error(res.stderr.trim() || `git ls-remote failed with exit code ${res.exitCode}`);
    }
    const branches: string[] = [];
    for (const line of res.stdout.split(/\r?\n/)) {
        const match = line.match(/^[0-9a-f]+\s+refs\/heads\/(.+)$/);
        if (match) {
            branches.push(match[1]);
        }
    }
    return branches;
}

/// Lists local branches in the repository at `cwd`.
export async function listBranches(cwd: string): Promise<string[]> {
    const res = await execGit(cwd, ["branch"]);
    if (res.exitCode !== 0) {
        throw new Error(res.stderr.trim() || `git branch failed with exit code ${res.exitCode}`);
    }
    const branches: string[] = [];
    for (const line of res.stdout.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) {
            continue;
        }
        // remove the leading '*' that marks the current branch
        const name = trimmed.replace(/^\*\s*/, "");
        branches.push(name);
    }
    return branches;
}

/// Returns the name of the currently checked out branch.
export async function currentBranch(cwd: string): Promise<string> {
    const res = await execGit(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]);
    if (res.exitCode !== 0) {
        throw new Error(res.stderr.trim() || `git rev-parse failed with exit code ${res.exitCode}`);
    }
    return res.stdout.trim();
}

/// Switches to the given branch in the repository at `cwd`.
export async function checkoutBranch(cwd: string, branch: string): Promise<void> {
    const res = await execGit(cwd, ["checkout", branch]);
    if (res.exitCode !== 0) {
        throw new Error(res.stderr.trim() || `git checkout failed with exit code ${res.exitCode}`);
    }
}

/// Fetches from the remote `origin`.
export async function fetchOrigin(cwd: string): Promise<void> {
    const res = await execGit(cwd, ["fetch", "origin"]);
    if (res.exitCode !== 0) {
        throw new Error(res.stderr.trim() || `git fetch failed with exit code ${res.exitCode}`);
    }
}

/// Resets the current branch hard to the given ref (discards local changes).
export async function resetHard(cwd: string, ref: string): Promise<void> {
    const res = await execGit(cwd, ["reset", "--hard", ref]);
    if (res.exitCode !== 0) {
        throw new Error(res.stderr.trim() || `git reset failed with exit code ${res.exitCode}`);
    }
}

/// Pulls changes from the remote into the current branch.
export async function pull(cwd: string): Promise<void> {
    const res = await execGit(cwd, ["pull"]);
    if (res.exitCode !== 0) {
        throw new Error(res.stderr.trim() || `git pull failed with exit code ${res.exitCode}`);
    }
}
