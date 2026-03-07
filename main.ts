import {
  App,
  Editor,
  MarkdownView,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  ItemView,
  WorkspaceLeaf,
  TFile,
} from "obsidian";
import Anthropic from "@anthropic-ai/sdk";

// ─── Constants ────────────────────────────────────────────────────────────────

const CLAUDE_VIEW_TYPE = "claude-ai-sidebar";
const DEFAULT_MODEL = "claude-opus-4-6";

// ─── Settings ─────────────────────────────────────────────────────────────────

interface ClaudePluginSettings {
  apiKey: string;
  model: string;
  maxTokens: number;
  systemPrompt: string;
}

const DEFAULT_SETTINGS: ClaudePluginSettings = {
  apiKey: "",
  model: DEFAULT_MODEL,
  maxTokens: 4096,
  systemPrompt:
    "You are a knowledgeable assistant helping with note-taking in Obsidian. " +
    "Be concise, clear, and helpful. When referencing note content, be specific.",
};

// ─── Conversation history entry ───────────────────────────────────────────────

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

// ─── Sidebar View ─────────────────────────────────────────────────────────────

class ClaudeSidebarView extends ItemView {
  plugin: ClaudePlugin;
  chatHistory: ChatMessage[] = [];
  private messagesEl: HTMLElement;
  private inputEl: HTMLTextAreaElement;
  private sendBtn: HTMLButtonElement;
  private statusEl: HTMLElement;

  constructor(leaf: WorkspaceLeaf, plugin: ClaudePlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return CLAUDE_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "Claude AI";
  }

  getIcon(): string {
    return "bot";
  }

  async onOpen(): Promise<void> {
    const container = this.containerEl.children[1] as HTMLElement;
    container.empty();
    container.addClass("claude-sidebar");

    // Header
    const header = container.createEl("div", { cls: "claude-header" });
    header.createEl("h4", { text: "Claude AI Assistant" });

    // Context buttons
    const ctxBar = container.createEl("div", { cls: "claude-ctx-bar" });
    const insertNoteBtn = ctxBar.createEl("button", {
      text: "Insert current note",
      cls: "claude-ctx-btn",
    });
    insertNoteBtn.addEventListener("click", () => this.insertCurrentNote());

    const clearBtn = ctxBar.createEl("button", {
      text: "Clear chat",
      cls: "claude-ctx-btn claude-ctx-btn--danger",
    });
    clearBtn.addEventListener("click", () => this.clearChat());

    // Messages area
    this.messagesEl = container.createEl("div", { cls: "claude-messages" });

    // Status
    this.statusEl = container.createEl("div", { cls: "claude-status" });

    // Input area
    const inputArea = container.createEl("div", { cls: "claude-input-area" });
    this.inputEl = inputArea.createEl("textarea", {
      cls: "claude-input",
      attr: { placeholder: "Ask Claude anything about your notes…", rows: "3" },
    });
    this.inputEl.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    this.sendBtn = inputArea.createEl("button", {
      text: "Send (Ctrl+Enter)",
      cls: "claude-send-btn",
    });
    this.sendBtn.addEventListener("click", () => this.sendMessage());

    this.renderMessages();
  }

  async onClose(): Promise<void> {
    // nothing to clean up
  }

  private renderMessages(): void {
    this.messagesEl.empty();
    if (this.chatHistory.length === 0) {
      const empty = this.messagesEl.createEl("div", {
        cls: "claude-empty-state",
        text: "No messages yet. Ask Claude something!",
      });
      empty.style.color = "var(--text-muted)";
      empty.style.textAlign = "center";
      empty.style.padding = "2rem 1rem";
      return;
    }
    for (const msg of this.chatHistory) {
      const msgEl = this.messagesEl.createEl("div", {
        cls: `claude-message claude-message--${msg.role}`,
      });
      const roleEl = msgEl.createEl("span", {
        cls: "claude-message-role",
        text: msg.role === "user" ? "You" : "Claude",
      });
      msgEl.createEl("div", { cls: "claude-message-content", text: msg.content });
    }
    // Scroll to bottom
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  private setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  private setLoading(loading: boolean): void {
    this.sendBtn.disabled = loading;
    this.inputEl.disabled = loading;
    this.setStatus(loading ? "Claude is thinking…" : "");
  }

  async sendMessage(): Promise<void> {
    const text = this.inputEl.value.trim();
    if (!text) return;

    if (!this.plugin.settings.apiKey) {
      new Notice("Please set your Anthropic API key in the plugin settings.");
      return;
    }

    this.inputEl.value = "";
    this.chatHistory.push({ role: "user", content: text, timestamp: Date.now() });
    this.renderMessages();
    this.setLoading(true);

    try {
      const reply = await this.plugin.callClaude(
        this.chatHistory.slice(0, -1).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        text
      );
      this.chatHistory.push({
        role: "assistant",
        content: reply,
        timestamp: Date.now(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      new Notice(`Claude error: ${message}`);
      this.chatHistory.push({
        role: "assistant",
        content: `Error: ${message}`,
        timestamp: Date.now(),
      });
    } finally {
      this.setLoading(false);
      this.renderMessages();
    }
  }

  async insertCurrentNote(): Promise<void> {
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) {
      new Notice("No active note found.");
      return;
    }
    const content = activeView.editor.getValue();
    const noteName = activeView.file?.name ?? "current note";
    const contextMsg = `Here is the content of my note "${noteName}":\n\n${content}`;
    this.inputEl.value = contextMsg;
    this.inputEl.focus();
  }

  clearChat(): void {
    this.chatHistory = [];
    this.renderMessages();
    this.setStatus("");
  }
}

// ─── Summarize Modal ──────────────────────────────────────────────────────────

class SummarizeModal extends Modal {
  plugin: ClaudePlugin;
  noteContent: string;
  noteName: string;
  private resultEl: HTMLElement;

  constructor(app: App, plugin: ClaudePlugin, noteContent: string, noteName: string) {
    super(app);
    this.plugin = plugin;
    this.noteContent = noteContent;
    this.noteName = noteName;
  }

  async onOpen(): Promise<void> {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("claude-modal");

    contentEl.createEl("h2", { text: `Summarize: ${this.noteName}` });

    this.resultEl = contentEl.createEl("div", { cls: "claude-modal-result" });
    this.resultEl.textContent = "Generating summary…";

    const copyBtn = contentEl.createEl("button", {
      text: "Copy to clipboard",
      cls: "claude-modal-copy-btn",
    });
    copyBtn.style.display = "none";
    copyBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(this.resultEl.textContent ?? "");
      new Notice("Copied to clipboard!");
    });

    const insertBtn = contentEl.createEl("button", {
      text: "Insert into note",
      cls: "claude-modal-insert-btn",
    });
    insertBtn.style.display = "none";
    insertBtn.addEventListener("click", () => {
      const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (activeView) {
        const editor = activeView.editor;
        const cursor = editor.getCursor();
        editor.replaceRange(
          `\n\n## Summary\n${this.resultEl.textContent}\n`,
          cursor
        );
        new Notice("Summary inserted!");
        this.close();
      }
    });

    try {
      const summary = await this.plugin.callClaude(
        [],
        `Please provide a concise, well-structured summary of the following note. ` +
          `Highlight key concepts, main points, and any action items.\n\nNote: "${this.noteName}"\n\n${this.noteContent}`
      );
      this.resultEl.textContent = summary;
      copyBtn.style.display = "";
      insertBtn.style.display = "";
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.resultEl.textContent = `Error: ${message}`;
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

// ─── Ask Claude Modal ─────────────────────────────────────────────────────────

class AskClaudeModal extends Modal {
  plugin: ClaudePlugin;
  noteContent: string;
  noteName: string;

  constructor(app: App, plugin: ClaudePlugin, noteContent: string, noteName: string) {
    super(app);
    this.plugin = plugin;
    this.noteContent = noteContent;
    this.noteName = noteName;
  }

  async onOpen(): Promise<void> {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("claude-modal");

    contentEl.createEl("h2", { text: `Ask Claude about: ${this.noteName}` });

    const questionInput = contentEl.createEl("textarea", {
      cls: "claude-modal-input",
      attr: {
        placeholder: "What would you like to know about this note?",
        rows: "3",
      },
    });

    const resultEl = contentEl.createEl("div", { cls: "claude-modal-result" });

    const askBtn = contentEl.createEl("button", {
      text: "Ask",
      cls: "claude-modal-ask-btn",
    });

    askBtn.addEventListener("click", async () => {
      const question = questionInput.value.trim();
      if (!question) return;
      askBtn.disabled = true;
      resultEl.textContent = "Thinking…";
      try {
        const answer = await this.plugin.callClaude(
          [],
          `Based on the following note, please answer this question: "${question}"\n\nNote: "${this.noteName}"\n\n${this.noteContent}`
        );
        resultEl.textContent = answer;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        resultEl.textContent = `Error: ${message}`;
      } finally {
        askBtn.disabled = false;
      }
    });

    questionInput.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        askBtn.click();
      }
    });

    questionInput.focus();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

// ─── Settings Tab ─────────────────────────────────────────────────────────────

class ClaudeSettingTab extends PluginSettingTab {
  plugin: ClaudePlugin;

  constructor(app: App, plugin: ClaudePlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Claude AI Assistant Settings" });

    new Setting(containerEl)
      .setName("Anthropic API Key")
      .setDesc("Your Anthropic API key. Get one at console.anthropic.com.")
      .addText((text) =>
        text
          .setPlaceholder("sk-ant-…")
          .setValue(this.plugin.settings.apiKey)
          .onChange(async (value) => {
            this.plugin.settings.apiKey = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Model")
      .setDesc("The Claude model to use.")
      .addDropdown((drop) =>
        drop
          .addOption("claude-opus-4-6", "Claude Opus 4.6 (Most capable)")
          .addOption("claude-sonnet-4-6", "Claude Sonnet 4.6 (Balanced)")
          .addOption("claude-haiku-4-5", "Claude Haiku 4.5 (Fast)")
          .setValue(this.plugin.settings.model)
          .onChange(async (value) => {
            this.plugin.settings.model = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Max Tokens")
      .setDesc("Maximum number of tokens in Claude's response.")
      .addSlider((slider) =>
        slider
          .setLimits(256, 8192, 256)
          .setValue(this.plugin.settings.maxTokens)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.maxTokens = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("System Prompt")
      .setDesc("Instructions that shape how Claude behaves.")
      .addTextArea((text) =>
        text
          .setPlaceholder("You are a helpful assistant…")
          .setValue(this.plugin.settings.systemPrompt)
          .onChange(async (value) => {
            this.plugin.settings.systemPrompt = value;
            await this.plugin.saveSettings();
          })
      );

    containerEl.createEl("h3", { text: "About" });
    const about = containerEl.createEl("p");
    about.textContent =
      "Claude AI Assistant v1.0.0 — Powered by Anthropic's Claude API.";
  }
}

// ─── Main Plugin ──────────────────────────────────────────────────────────────

export default class ClaudePlugin extends Plugin {
  settings: ClaudePluginSettings;
  private anthropic: Anthropic | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();

    // Register the sidebar view
    this.registerView(CLAUDE_VIEW_TYPE, (leaf) => new ClaudeSidebarView(leaf, this));

    // Ribbon icon to open sidebar
    this.addRibbonIcon("bot", "Open Claude AI sidebar", () => {
      this.activateSidebarView();
    });

    // Status bar item
    const statusBarItem = this.addStatusBarItem();
    statusBarItem.setText("Claude AI");

    // ── Commands ────────────────────────────────────────────────────────────

    this.addCommand({
      id: "open-claude-sidebar",
      name: "Open Claude AI sidebar",
      callback: () => this.activateSidebarView(),
    });

    this.addCommand({
      id: "summarize-current-note",
      name: "Summarize current note",
      editorCallback: (editor: Editor, view: MarkdownView) => {
        if (!this.settings.apiKey) {
          new Notice("Please set your Anthropic API key in the plugin settings.");
          return;
        }
        const content = editor.getValue();
        const name = view.file?.name ?? "Untitled";
        new SummarizeModal(this.app, this, content, name).open();
      },
    });

    this.addCommand({
      id: "ask-claude-about-note",
      name: "Ask Claude about current note",
      editorCallback: (editor: Editor, view: MarkdownView) => {
        if (!this.settings.apiKey) {
          new Notice("Please set your Anthropic API key in the plugin settings.");
          return;
        }
        const content = editor.getValue();
        const name = view.file?.name ?? "Untitled";
        new AskClaudeModal(this.app, this, content, name).open();
      },
    });

    this.addCommand({
      id: "generate-note-ideas",
      name: "Generate ideas for current note",
      editorCallback: async (editor: Editor, view: MarkdownView) => {
        if (!this.settings.apiKey) {
          new Notice("Please set your Anthropic API key in the plugin settings.");
          return;
        }
        const content = editor.getValue();
        const name = view.file?.name ?? "Untitled";
        new Notice("Generating ideas…");
        try {
          const ideas = await this.callClaude(
            [],
            `Based on the note below, suggest 5 interesting directions, related topics, or follow-up ideas I could explore. Format as a numbered list.\n\nNote: "${name}"\n\n${content}`
          );
          const cursor = editor.getCursor("to");
          editor.replaceRange(`\n\n## Ideas & Next Steps\n${ideas}\n`, cursor);
          new Notice("Ideas inserted!");
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          new Notice(`Error: ${message}`);
        }
      },
    });

    this.addCommand({
      id: "improve-writing",
      name: "Improve writing in current note",
      editorCallback: async (editor: Editor, view: MarkdownView) => {
        if (!this.settings.apiKey) {
          new Notice("Please set your Anthropic API key in the plugin settings.");
          return;
        }
        const selected = editor.getSelection();
        if (!selected) {
          new Notice("Please select some text to improve.");
          return;
        }
        new Notice("Improving writing…");
        try {
          const improved = await this.callClaude(
            [],
            `Please improve the following text for clarity, conciseness, and readability. Keep the meaning intact and preserve any Markdown formatting. Return only the improved text.\n\n${selected}`
          );
          editor.replaceSelection(improved);
          new Notice("Writing improved!");
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          new Notice(`Error: ${message}`);
        }
      },
    });

    this.addCommand({
      id: "explain-selection",
      name: "Explain selected text",
      editorCallback: async (editor: Editor, view: MarkdownView) => {
        if (!this.settings.apiKey) {
          new Notice("Please set your Anthropic API key in the plugin settings.");
          return;
        }
        const selected = editor.getSelection();
        if (!selected) {
          new Notice("Please select some text to explain.");
          return;
        }
        new Notice("Asking Claude to explain…");
        try {
          const explanation = await this.callClaude(
            [],
            `Please explain the following text in simple, clear terms. Be thorough but concise.\n\n${selected}`
          );
          const cursor = editor.getCursor("to");
          editor.replaceRange(
            `\n\n> [!note] Explanation\n> ${explanation.replace(/\n/g, "\n> ")}\n`,
            cursor
          );
          new Notice("Explanation added as callout!");
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          new Notice(`Error: ${message}`);
        }
      },
    });

    // ── Settings tab ────────────────────────────────────────────────────────
    this.addSettingTab(new ClaudeSettingTab(this.app, this));

    console.log("Claude AI Assistant loaded.");
  }

  onunload(): void {
    console.log("Claude AI Assistant unloaded.");
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    // Invalidate cached client when key changes
    this.anthropic = null;
  }

  private getClient(): Anthropic {
    if (!this.anthropic || !this.settings.apiKey) {
      this.anthropic = new Anthropic({
        apiKey: this.settings.apiKey,
        dangerouslyAllowBrowser: true,
      });
    }
    return this.anthropic;
  }

  async callClaude(
    history: Array<{ role: "user" | "assistant"; content: string }>,
    userMessage: string
  ): Promise<string> {
    const client = this.getClient();

    const messages: Anthropic.MessageParam[] = [
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: userMessage },
    ];

    const stream = await client.messages.stream({
      model: this.settings.model,
      max_tokens: this.settings.maxTokens,
      system: this.settings.systemPrompt,
      thinking: { type: "adaptive" },
      messages,
    });

    const finalMessage = await stream.finalMessage();

    const textBlock = finalMessage.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      throw new Error("No text response from Claude.");
    }
    return textBlock.text;
  }

  async activateSidebarView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(CLAUDE_VIEW_TYPE)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false) ?? workspace.getLeaf(true);
      await leaf.setViewState({ type: CLAUDE_VIEW_TYPE, active: true });
    }
    workspace.revealLeaf(leaf);
  }
}
