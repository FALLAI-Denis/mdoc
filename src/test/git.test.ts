import { describe, it, beforeEach, afterEach } from 'mocha';
import * as os from 'os';
import * as path from 'path';
import { promises as fs } from 'fs';
import assert from 'assert';
import { execGit, cloneRepo, listBranches, currentBranch, checkoutBranch, lsRemoteHeads } from '../main/util/git';

async function initGitRepo(dir: string, branchName = "main"): Promise<void> {
    await fs.mkdir(dir, { recursive: true });
    await execGit(dir, ["init"]);
    await execGit(dir, ["config", "user.email", "test@test.com"]);
    await execGit(dir, ["config", "user.name", "Test"]);
    await fs.writeFile(`${dir}/README.md`, "# hello");
    await execGit(dir, ["add", "README.md"]);
    await execGit(dir, ["checkout", "-b", branchName]);
    await execGit(dir, ["commit", "-m", "initial"]);
}

describe('Git util', () => {
    let repoDir: string;

    beforeEach(async () => {
        repoDir = path.join(os.tmpdir(), `mdoc-git-test-${Date.now()}`);
        await initGitRepo(repoDir);
    });

    afterEach(async () => {
        await fs.rm(repoDir, { recursive: true, force: true });
    });

    it('should list local branches', async () => {
        const branches = await listBranches(repoDir);
        assert.ok(branches.length > 0);
        assert.ok(branches.includes("main"));
    });

    it('should return the current branch', async () => {
        const branch = await currentBranch(repoDir);
        assert.strictEqual(branch, "main");
    });

    it('should list remote heads of a local repository', async () => {
        const branches = await lsRemoteHeads(repoDir);
        assert.ok(branches.length > 0);
        assert.ok(branches.includes("main"));
    });

    it('should clone a repository into a new directory', async () => {
        const cloneName = `mdoc-git-clone-${Date.now()}`;
        await cloneRepo(os.tmpdir(), repoDir, cloneName);
        const clonedDir = path.join(os.tmpdir(), cloneName);
        try {
            assert.ok(await fs.stat(clonedDir));
            const branches = await listBranches(clonedDir);
            assert.ok(branches.includes("main"));
            assert.strictEqual(await currentBranch(clonedDir), "main");
        }
        finally {
            await fs.rm(clonedDir, { recursive: true, force: true });
        }
    });

    it('should switch branch', async () => {
        await execGit(repoDir, ["checkout", "-b", "feature"]);
        await fs.writeFile(`${dirFile(repoDir, "feature.md")}`, "feature");
        await execGit(repoDir, ["add", "feature.md"]);
        await execGit(repoDir, ["commit", "-m", "feature"]);
        await checkoutBranch(repoDir, "main");
        assert.strictEqual(await currentBranch(repoDir), "main");
    });
});

function dirFile(dir: string, file: string): string {
    return path.join(dir, file);
}
