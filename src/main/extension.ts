// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import * as os from 'os';
import { GitSource } from './source/gitSourceAdapter';
import { docViewer } from './gui/docViewer';
import { docProjects } from './source/projects';
import { SourceAdapter } from './source/sourceAdapter';
import { lsRemoteHeads } from './util/git';

let sources: SourceAdapter[] = [];

function disposeSources() {
	for (const source of sources) {
		source.dispose();
	}
	sources = [];
}

export function dropSource(source: SourceAdapter) {
	const idx = sources.indexOf(source);
	if (idx >= 0) {
		sources.splice(idx, 1);
		docProjects.removeProject(source.uri);
	}
	source.dispose();
}

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export async function activate(context: vscode.ExtensionContext) {
	registerCommands(context);
	docViewer.init(context);

	// load and register current projects
	await docProjects.init();
	context.subscriptions.push(docProjects);
	for (const proj of docProjects.projects.projects) {
		const source = new GitSource(proj.uri);
		docViewer.addProject(source);
		sources.push(source);
	}

	docProjects.projectsChanged(projects => {
		disposeSources();
		sources = projects.projects.map(p => new GitSource(p.uri));
		docViewer.refreshProjects(sources);
	});

	context.subscriptions.push(docViewer);
}

// this method is called when your extension is deactivated
export function deactivate() {
	disposeSources();
}

function registerCommands(context: vscode.ExtensionContext) {
	context.subscriptions.push(
		// Add documentation project from the filesystem
		vscode.commands.registerCommand("mdoc.add.fromFilesystem", async () => {
			const result = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, openLabel: vscode.l10n.t("Select handbook folder") });
			if (result && result.length === 1) {
				const projectUri = result[0];
				docProjects.addProject({ uri: projectUri.toString() });
				const source = new GitSource(projectUri.toString());
				docViewer.addProject(source);
			}
		}),
		// Add documentation project from git repository
		vscode.commands.registerCommand("mdoc.add.fromGit", async () => {
			addProjectFromGit();
		})
	);
}

async function addProjectFromGit() {
	const gitConfig = vscode.workspace.getConfiguration("mdoc.git");
	const serverUrl = gitConfig.get<string>("serverUrl", "");
	const defaultRepoPath = gitConfig.get<string>("defaultRepoPath", "");

	// choose protocol (SSH proposed by default)
	const protocolPick = await vscode.window.showQuickPick([
		{ label: vscode.l10n.t("SSH"), description: vscode.l10n.t("SSH protocol (proposed by default)"), alwaysShow: true },
		{ label: vscode.l10n.t("HTTPS"), description: vscode.l10n.t("HTTPS protocol") }
	], {
		placeHolder: vscode.l10n.t("Choose the protocol to clone")
	});
	if (!protocolPick) {
		return;
	}
	const protocol: "ssh" | "https" = protocolPick.label === vscode.l10n.t("SSH") ? "ssh" : "https";

	// repository path, default from settings
	const repoPathInput = await vscode.window.showInputBox({
		prompt: vscode.l10n.t("Enter the repository path on the git server"),
		placeHolder: defaultRepoPath || "user/repository.git",
		value: defaultRepoPath,
		validateInput: (value) => {
			if (!value || value.trim().length === 0) {
				return vscode.l10n.t("A repository path is required");
			}
			return undefined;
		}
	});
	if (!repoPathInput) {
		return;
	}
	const repoPath = repoPathInput.trim();

	const remoteUrl = buildRemoteUrl(serverUrl, repoPath, protocol);

	// list remote branches to let the user choose one
	let branches: string[];
	try {
		branches = await lsRemoteHeads(remoteUrl);
	}
	catch (err) {
		vscode.window.showErrorMessage(vscode.l10n.t("Could not read branches from repository: {0}", `${err}`));
		return;
	}

	const defaultBranch = branches.length > 0 ? branches[0] : undefined;
	const branchPicks = branches.map(b => ({ label: b, description: b === defaultBranch ? vscode.l10n.t("default branch") : undefined }));
	branchPicks.push({ label: vscode.l10n.t("Other branch..."), description: vscode.l10n.t("Specify a branch name manually") });

	const branchPick = await vscode.window.showQuickPick(branchPicks, {
		placeHolder: vscode.l10n.t("Choose the branch to clone")
	});
	if (!branchPick) {
		return;
	}

	let branch: string | undefined;
	if (branchPick.label === vscode.l10n.t("Other branch...")) {
		branch = await vscode.window.showInputBox({
			prompt: vscode.l10n.t("Enter the branch name to clone"),
			placeHolder: "main"
		});
		if (!branch) {
			return;
		}
	}
	else {
		branch = branchPick.label;
	}

	// destination folder where the repository will be cloned
	const repoName = repoNameFromUrl(remoteUrl);
	const defaultDest = `${os.homedir()}/.mdoc/repos/${repoName}`;
	const destInput = await vscode.window.showInputBox({
		prompt: vscode.l10n.t("Choose the local folder where the repository will be cloned"),
		value: defaultDest
	});
	if (!destInput) {
		return;
	}
	const destDir = destInput.replace(/\\/g, "/");

	try {
		await GitSource.clone(remoteUrl, destDir, branch);
	}
	catch (err) {
		vscode.window.showErrorMessage(vscode.l10n.t("Could not clone repository: {0}", `${err}`));
		return;
	}

	docProjects.addProject({ uri: vscode.Uri.file(destDir).toString() });
	const source = new GitSource(vscode.Uri.file(destDir).toString());
	docViewer.addProject(source);
}

function buildRemoteUrl(serverUrl: string, repoPath: string, protocol: "ssh" | "https"): string {
	let host = serverUrl.trim();
	if (host.startsWith("https://")) {
		host = host.slice("https://".length);
	}
	else if (host.startsWith("http://")) {
		host = host.slice("http://".length);
	}
	else if (host.startsWith("ssh://")) {
		host = host.slice("ssh://".length);
	}
	else if (host.startsWith("git@")) {
		host = host.slice("git@".length);
	}
	host = host.replace(/\/+$/, "");

	if (protocol === "ssh") {
		return `git@${host}:${repoPath}`;
	}
	return `https://${host}/${repoPath}`;
}

function repoNameFromUrl(remoteUrl: string): string {
	let name = remoteUrl.trim();
	if (name.endsWith(".git")) {
		name = name.slice(0, -4);
	}
	// scp-like syntax: git@host:user/repo
	const scpMatch = name.match(/^[^@]+@[^:]+:(.+)$/);
	if (scpMatch) {
		name = scpMatch[1];
	}
	const parts = name.split(/[\/\\]/);
	return parts[parts.length - 1] || "repository";
}
