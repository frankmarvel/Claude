import { useState, useRef } from "react";
import Anthropic from "@anthropic-ai/sdk";
import Model3DViewer from "./Model3DViewer";
import type { AppSettings } from "../types";

interface ImageTo3DProps {
  settings: AppSettings;
  onClose: () => void;
}

export default function ImageTo3D({ settings, onClose }: ImageTo3DProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [model3D, setModel3D] = useState<object | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setSelectedImage(base64);
      setModel3D(null);
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const generateModel = async () => {
    if (!selectedImage || !settings.apiKey) {
      setError(settings.apiKey ? "Please select an image" : "Please set your API key");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const client = new Anthropic({
        apiKey: settings.apiKey,
        dangerouslyAllowBrowser: true,
      });

      const response = await client.messages.create({
        model: settings.model,
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: "image/jpeg",
                  data: selectedImage.split(",")[1],
                },
              },
              {
                type: "text",
                text: `Analyze this image and generate a Three.js JSON model that represents the main objects and structures in the image.

Create a Three.js geometry with the following structure:
- Identify the main objects/landmarks in the image
- Generate geometries (boxes, spheres, cones, etc.) to represent them
- Position them appropriately in 3D space

Return ONLY valid Three.js JSON format like this example:
{
  "metadata": {
    "version": 4.5,
    "type": "Object",
    "generator": "ImageTo3D"
  },
  "geometries": [
    {
      "uuid": "geo-main",
      "type": "BoxGeometry",
      "width": 10,
      "height": 20,
      "depth": 5
    }
  ],
  "materials": [
    {
      "uuid": "mat-main",
      "type": "MeshPhongMaterial",
      "color": 8355711,
      "specular": 111111,
      "shininess": 30
    }
  ],
  "object": {
    "uuid": "root",
    "type": "Scene",
    "children": [
      {
        "uuid": "obj-main",
        "type": "Mesh",
        "geometry": "geo-main",
        "material": "mat-main",
        "position": [0, 0, 0],
        "scale": [1, 1, 1]
      }
    ]
  }
}

Generate a detailed multi-object model with proper geometries, materials, and positioning based on the image content.`,
              },
            ],
          },
        ],
      });

      const content = response.content[0];
      if (content.type !== "text") {
        throw new Error("Unexpected response format");
      }

      // Extract JSON from the response
      const jsonMatch = content.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("No valid JSON found in response");
      }

      const modelData = JSON.parse(jsonMatch[0]);
      setModel3D(modelData);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(`Error generating model: ${message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="image-to-3d-panel">
      <div className="panel-header">
        <h2>Image to 3D Model</h2>
        <button className="btn-close" onClick={onClose}>✕</button>
      </div>

      <div className="panel-content">
        {!model3D ? (
          <div className="upload-section">
            <div className="image-preview">
              {selectedImage ? (
                <img src={selectedImage} alt="Selected" />
              ) : (
                <div className="placeholder">
                  <p>No image selected</p>
                </div>
              )}
            </div>

            <div className="controls">
              <button
                className="btn-secondary"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
              >
                {selectedImage ? "Change Image" : "Select Image"}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                style={{ display: "none" }}
              />

              <button
                className="btn-primary"
                onClick={generateModel}
                disabled={!selectedImage || loading}
              >
                {loading ? "Generating 3D Model..." : "Generate 3D Model"}
              </button>
            </div>

            {error && <div className="error-message">{error}</div>}
          </div>
        ) : (
          <div className="viewer-section">
            <Model3DViewer modelData={model3D} />
            <button className="btn-secondary" onClick={() => setModel3D(null)}>
              ← Back to Upload
            </button>
          </div>
        )}
      </div>

      <style>{`
        .image-to-3d-panel {
          display: flex;
          flex-direction: column;
          height: 100%;
          background: var(--background-secondary);
          border-left: 1px solid var(--divider-color);
        }

        .panel-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 1rem;
          border-bottom: 1px solid var(--divider-color);
        }

        .panel-header h2 {
          margin: 0;
          font-size: 1.1rem;
        }

        .btn-close {
          background: none;
          border: none;
          font-size: 1.5rem;
          cursor: pointer;
          color: var(--text-muted);
        }

        .btn-close:hover {
          color: var(--text-primary);
        }

        .panel-content {
          flex: 1;
          overflow-y: auto;
          padding: 1rem;
        }

        .upload-section {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .image-preview {
          border: 2px dashed var(--divider-color);
          border-radius: 8px;
          padding: 2rem;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 300px;
          background: var(--background-primary);
        }

        .image-preview img {
          max-width: 100%;
          max-height: 100%;
          border-radius: 4px;
        }

        .placeholder {
          text-align: center;
          color: var(--text-muted);
        }

        .controls {
          display: flex;
          gap: 0.5rem;
          flex-wrap: wrap;
        }

        .btn-primary,
        .btn-secondary {
          padding: 0.75rem 1.5rem;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 0.9rem;
          font-weight: 500;
          transition: all 0.2s;
        }

        .btn-primary {
          background: var(--accent-color);
          color: white;
        }

        .btn-primary:hover:not(:disabled) {
          opacity: 0.9;
        }

        .btn-primary:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .btn-secondary {
          background: var(--button-secondary-bg);
          color: var(--text-primary);
        }

        .btn-secondary:hover:not(:disabled) {
          background: var(--button-secondary-hover-bg);
        }

        .btn-secondary:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .error-message {
          padding: 0.75rem 1rem;
          background: #fee;
          border: 1px solid #fcc;
          border-radius: 4px;
          color: #c33;
          font-size: 0.9rem;
        }

        .viewer-section {
          display: flex;
          flex-direction: column;
          gap: 1rem;
          height: 100%;
        }
      `}</style>
    </div>
  );
}
