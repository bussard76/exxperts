import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiRequestError } from "../api";
import { WORKSPACE_PATH_DRAG_TYPE } from "../composer-text-insertion";
import { listWorkspaceFiles, type WorkspaceFileEntry } from "../workspace-files-api";
import { useHoverTooltip } from "./workspace-hover-tooltip";

interface Props {
	agentId: string;
	conversationId: string;
	ready?: boolean;
	selectedPath?: string | null;
	onFileSelect?: (entry: WorkspaceFileEntry) => void;
}

const ROOT_PATH = "";
const FILE_TREE_REFRESH_MS = 2000;

export function WorkspaceFileBrowser({ agentId, conversationId, ready = false, selectedPath = null, onFileSelect }: Props) {
	const [root, setRoot] = useState<{ displayLabel: string; basename: string } | null>(null);
	const fileButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
	const previousSelectedPathRef = useRef<string | null>(selectedPath);
	const [entriesByPath, setEntriesByPath] = useState<Record<string, WorkspaceFileEntry[]>>({});
	const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
	const [loadingPaths, setLoadingPaths] = useState<Set<string>>(() => new Set());
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [loadedFor, setLoadedFor] = useState("");
	const identity = JSON.stringify([agentId, conversationId]);
	const entriesByPathRef = useRef(entriesByPath);
	entriesByPathRef.current = entriesByPath;
	const refreshInFlightRef = useRef(false);
	const generationRef = useRef(0);
	const readyRef = useRef(ready);
	readyRef.current = ready;
	const failedInitialRef = useRef<number | null>(null);

	useEffect(() => {
		const generation = ++generationRef.current;
		failedInitialRef.current = null;
		setRoot(null);
		setEntriesByPath({});
		setExpanded(new Set());
		setLoadingPaths(new Set());
		setLoading(true);
		setError(null);
		void loadDirectory(ROOT_PATH, generation, true, false, true);
		return () => {
			generationRef.current += 1;
		};
	}, [agentId, conversationId]);

	useEffect(() => {
		if (ready) recoverInitial();
	}, [ready, agentId, conversationId]);

	useEffect(() => {
		let active = true;
		const generation = generationRef.current;
		const refreshLoadedDirectories = async (): Promise<void> => {
			if (!active || document.visibilityState === "hidden" || refreshInFlightRef.current) return;
			const paths = Object.keys(entriesByPathRef.current);
			if (paths.length === 0) return;
			refreshInFlightRef.current = true;
			try {
				await Promise.all(paths.map((relativePath) => loadDirectory(relativePath, generation, relativePath === ROOT_PATH, true)));
			} finally {
				refreshInFlightRef.current = false;
			}
		};
		const onFocus = () => { void refreshLoadedDirectories(); };
		const onVisibilityChange = () => { if (document.visibilityState === "visible") void refreshLoadedDirectories(); };
		const timer = window.setInterval(() => { void refreshLoadedDirectories(); }, FILE_TREE_REFRESH_MS);
		window.addEventListener("focus", onFocus);
		document.addEventListener("visibilitychange", onVisibilityChange);
		return () => {
			active = false;
			window.clearInterval(timer);
			window.removeEventListener("focus", onFocus);
			document.removeEventListener("visibilitychange", onVisibilityChange);
		};
	}, [agentId, conversationId]);

	useEffect(() => {
		const previousPath = previousSelectedPathRef.current;
		previousSelectedPathRef.current = selectedPath;
		if (!previousPath || selectedPath) return;
		const frame = window.requestAnimationFrame(() => fileButtonRefs.current[previousPath]?.focus());
		return () => window.cancelAnimationFrame(frame);
	}, [selectedPath]);

	function recoverInitial(): void {
		const generation = failedInitialRef.current;
		if (!readyRef.current || generation === null || generation !== generationRef.current) return;
		failedInitialRef.current = null;
		void loadDirectory(ROOT_PATH, generation, true);
	}

	async function loadDirectory(relativePath: string, generation = generationRef.current, isRoot = false, background = false, initial = false): Promise<void> {
		const initialBeforeReady = initial && !readyRef.current;
		let recover = false;
		setLoadingPaths((current) => new Set(current).add(relativePath));
		if (isRoot && !background) setLoading(true);
		try {
			const listing = await listWorkspaceFiles(agentId, conversationId, relativePath);
			if (generation !== generationRef.current) return;
			setRoot(listing.root);
			setEntriesByPath((current) => ({ ...current, [listing.path]: listing.entries }));
			if (!background || isRoot) setError(null);
		} catch (cause) {
			if (generation === generationRef.current && initialBeforeReady && cause instanceof ApiRequestError && cause.status === 503 && cause.code === "box_failed") {
				failedInitialRef.current = generation;
				recover = true;
			}
			if (generation === generationRef.current && (!background || isRoot)) setError((cause as Error).message || "Failed to load workspace files.");
		} finally {
			if (generation !== generationRef.current) return;
			setLoadingPaths((current) => {
				const next = new Set(current);
				next.delete(relativePath);
				return next;
			});
			if (isRoot && !background) { setLoading(false); setLoadedFor(identity); }
		}
		if (recover) recoverInitial();
	}

	function toggleDirectory(entry: WorkspaceFileEntry): void {
		setExpanded((current) => {
			const next = new Set(current);
			if (next.has(entry.relativePath)) {
				next.delete(entry.relativePath);
				return next;
			}
			next.add(entry.relativePath);
			return next;
		});
		if (!entriesByPath[entry.relativePath] && !loadingPaths.has(entry.relativePath)) void loadDirectory(entry.relativePath);
	}

	const { show: showTooltip, hide: hideTooltip, tooltip } = useHoverTooltip();

	function renderEntries(relativePath: string, depth: number): ReactNode {
		return (entriesByPath[relativePath] ?? []).map((entry) => {
			const isDirectory = entry.kind === "directory";
			const isOpen = expanded.has(entry.relativePath);
			const isLoading = loadingPaths.has(entry.relativePath);
			const childEntries = entriesByPath[entry.relativePath];
			return (
				<Fragment key={entry.relativePath}>
					{isDirectory ? (
						<button
							type="button"
							className="workspace-file-browser-entry workspace-file-browser-directory"
							style={{ paddingLeft: `${10 + depth * 14}px` }}
							aria-expanded={isOpen}
							aria-label={isOpen ? `Collapse ${entry.name}` : `Expand ${entry.name}`}
							onMouseEnter={(event) => showTooltip(event, entry.name)}
							onMouseLeave={hideTooltip}
							onClick={() => toggleDirectory(entry)}
						>
							<span className="workspace-file-browser-caret" aria-hidden="true">{isOpen ? "▾" : "▸"}</span>
							<span className="workspace-file-browser-icon workspace-file-browser-folder" aria-hidden="true" />
							<span className="workspace-file-browser-name">{entry.name}</span>
							{isLoading && <span className="workspace-file-browser-loading" aria-label="Loading">…</span>}
						</button>
					) : (
						<button
							type="button"
							ref={(node) => { fileButtonRefs.current[entry.relativePath] = node; }}
							className={`workspace-file-browser-entry workspace-file-browser-file${selectedPath === entry.relativePath ? " selected" : ""}`}
							aria-current={selectedPath === entry.relativePath ? "true" : undefined}
							style={{ paddingLeft: `${24 + depth * 14}px` }}
							onMouseEnter={(event) => showTooltip(event, entry.name)}
							onMouseLeave={hideTooltip}
							draggable
							onDragStart={(event) => {
								hideTooltip();
								event.dataTransfer.setData(WORKSPACE_PATH_DRAG_TYPE, entry.relativePath);
								event.dataTransfer.setData("text/plain", entry.relativePath);
								event.dataTransfer.effectAllowed = "copy";
							}}
							onClick={() => onFileSelect?.(entry)}
						>
							<span className="workspace-file-browser-icon workspace-file-browser-document" aria-hidden="true" />
							<span className="workspace-file-browser-name">{entry.name}</span>
						</button>
					)}
					{isDirectory && isOpen && (
						<div className="workspace-file-browser-children">
							{isLoading && !childEntries ? <p className="workspace-file-browser-status" style={{ paddingLeft: `${24 + (depth + 1) * 14}px` }}>Loading…</p> : childEntries?.length === 0 ? <p className="workspace-file-browser-status" style={{ paddingLeft: `${24 + (depth + 1) * 14}px` }}>Empty folder.</p> : renderEntries(entry.relativePath, depth + 1)}
						</div>
					)}
				</Fragment>
			);
		});
	}

	return (
		<section className="sidebar-workspace-files" aria-label="Workspace files">
			<header className="workspace-file-browser-head">
				<span className="workspace-file-browser-head-label">{loadedFor === identity ? root?.displayLabel || root?.basename || "Workspace" : "Workspace"}</span>
				{loadedFor === identity && root && <span className="workspace-file-browser-count">{entriesByPath[ROOT_PATH]?.length ?? 0}</span>}
			</header>
			{loadedFor !== identity || loading ? <p className="workspace-file-browser-status">Loading…</p> : error ? <p className="workspace-file-browser-status workspace-file-browser-error">{error}</p> : !root ? <p className="workspace-file-browser-status">No workspace folder connected.</p> : entriesByPath[ROOT_PATH]?.length === 0 ? <p className="workspace-file-browser-status">The workspace is empty.</p> : <div className="workspace-file-browser-tree">{renderEntries(ROOT_PATH, 0)}</div>}
			{tooltip}
		</section>
	);
}
