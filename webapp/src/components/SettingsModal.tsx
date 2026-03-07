import React, { useState } from "react";
import type { AppSettings } from "../types";

interface SettingsModalProps {
  settings: AppSettings;
  onSave: (settings: AppSettings) => void;
  onClose: () => void;
}

export default function SettingsModal({ settings, onSave, onClose }: SettingsModalProps) {
  const [local, setLocal] = useState<AppSettings>({ ...settings });

  const handleSave = () => {
    onSave(local);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Settings</h2>
          <button className="icon-btn" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="modal-body">
          <h3>Claude AI</h3>

          <div className="setting-row">
            <label className="setting-label">
              Anthropic API Key
              <span className="setting-desc">Get yours at console.anthropic.com</span>
            </label>
            <input
              type="password"
              className="setting-input"
              value={local.apiKey}
              onChange={(e) => setLocal({ ...local, apiKey: e.target.value })}
              placeholder="sk-ant-…"
            />
            {local.apiKey && (
              <p className="setting-warn">
                ⚠️ API key stored in browser localStorage. Do not use on shared computers.
              </p>
            )}
          </div>

          <div className="setting-row">
            <label className="setting-label">
              Model
              <span className="setting-desc">Which Claude model to use</span>
            </label>
            <select
              className="setting-input"
              value={local.model}
              onChange={(e) => setLocal({ ...local, model: e.target.value })}
            >
              <option value="claude-opus-4-6">Claude Opus 4.6 (Most capable)</option>
              <option value="claude-sonnet-4-6">Claude Sonnet 4.6 (Balanced)</option>
              <option value="claude-haiku-4-5">Claude Haiku 4.5 (Fast)</option>
            </select>
          </div>

          <div className="setting-row">
            <label className="setting-label">
              System Prompt
              <span className="setting-desc">Instructions that shape how Claude behaves</span>
            </label>
            <textarea
              className="setting-input setting-textarea"
              value={local.systemPrompt}
              onChange={(e) => setLocal({ ...local, systemPrompt: e.target.value })}
              rows={4}
              placeholder="You are a helpful assistant…"
            />
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSave}>Save</button>
        </div>
      </div>
    </div>
  );
}
