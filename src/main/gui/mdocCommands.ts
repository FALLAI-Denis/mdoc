// this file contains the implementation of most of the mdoc commands, related to the GUI

import * as vscode from 'vscode';
import { DocViewer, Node } from "./docViewer";
import { SourceAdapter } from '../source/sourceAdapter';
import { GitSource } from '../source/gitSourceAdapter';

export function registerMdocCommands(context: vscode.ExtensionContext, docViewer: DocViewer) {
    context.subscriptions.push(
        // Open document source
        vscode.commands.registerCommand("mdoc.openSourceFromSidebar", async (node: Node) => {
            const docUri = node.docUri;
            const source = node.source;
            if (docUri && source) {
                openDocumentSource(source, docUri);
            }
        }),
        // Open `index.md`
        vscode.commands.registerCommand("mdoc.openIndexFromSidebar", async (node: Node) => {
            const source = node.source;
            if (source) {
                openDocumentSource(source, "index.md");
            }
        }),
        // Switch the git branch of a documentation project
        vscode.commands.registerCommand("mdoc.project.switchBranch", async (node: Node) => {
            const source = node.project?.source;
            if (!(source instanceof GitSource)) {
                return;
            }
            let branches: string[];
            try {
                branches = await source.getBranches();
            }
            catch (err) {
                vscode.window.showErrorMessage(vscode.l10n.t("Could not list branches: {0}", `${err}`));
                return;
            }
            if (branches.length === 0) {
                vscode.window.showInformationMessage(vscode.l10n.t("No branches found"));
                return;
            }
            const branchPick = await vscode.window.showQuickPick(branches.map(b => ({ label: b })), {
                placeHolder: vscode.l10n.t("Choose the branch to switch to")
            });
            if (!branchPick) {
                return;
            }
            try {
                await source.switchBranch(branchPick.label);
            }
            catch (err) {
                vscode.window.showErrorMessage(vscode.l10n.t("Could not switch branch: {0}", `${err}`));
            }
        })
    );
}

async function openDocumentSource(source: SourceAdapter, docUri: string) {
    const filePath = source.getDocumentFileLocation(docUri);
    try {
        const textDocument = await vscode.workspace.openTextDocument(filePath);
        vscode.window.showTextDocument(textDocument);
    }
    catch (err) {
        // probably file does not exist
        vscode.window.showErrorMessage(vscode.l10n.t("Cannot find file '{0}'", `${filePath}`));
    }
}