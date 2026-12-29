import { CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3, type Material } from "three";
import { GeometryBatch } from "@/components/three/GeometryBatch";
import { createCanvas } from "@/components/three/textures";
import { gameFont } from "./kit";

export interface RadioModel {
  root: Group;
  /** Lights the dial and moves the needle. */
  setOn: (isOn: boolean) => void;
}

/** Retro radio on a crate. It looks towards +z. */
export function createRadio(wood: Material): RadioModel {
  const root = new Group();
  const crate = new GeometryBatch();
  for (const y of [0.06, 0.19, 0.32]) {
    for (const z of [-0.17, 0.17]) crate.box({ size: [0.58, 0.11, 0.02], position: [0, y, z], color: "#8a6a49", grain: "x", uvOffset: [y, z] });
    for (const x of [-0.28, 0.28]) crate.box({ size: [0.02, 0.11, 0.34], position: [x, y, 0], color: "#7a5c3f", grain: "z", uvOffset: [y, x] });
  }
  for (const z of [-0.12, 0, 0.12]) crate.box({ size: [0.6, 0.022, 0.112], position: [0, 0.388, z], color: "#957350", grain: "x", uvOffset: [z, 0.4] });
  root.add(new Mesh(crate.build(), wood));

  const shell = new GeometryBatch();
  const chrome = new GeometryBatch();
  const cloth = new GeometryBatch();
  const y = 0.4;
  // Rounded case: a box with tubes on its edges
  shell.box({ size: [0.46, 0.25, 0.15], position: [0, y + 0.15, 0], color: "#c9472f" });
  for (const x of [-0.23, 0.23]) shell.tube([new Vector3(x, y + 0.025, 0), new Vector3(x, y + 0.275, 0)], 0.075, 0.075, 20, "#c9472f", { capped: true });
  shell.box({ size: [0.5, 0.012, 0.158], position: [0, y + 0.2, 0], color: "#f3ead0" });
  for (const x of [-0.17, 0.17]) chrome.tube([new Vector3(x, y, 0.03), new Vector3(x, y + 0.026, 0.03)], 0.016, 0.02, 12, "#2a2a2a");
  // Speaker cloth and its chrome ring
  cloth.tube([new Vector3(-0.11, y + 0.135, 0.07), new Vector3(-0.11, y + 0.135, 0.08)], 0.09, 0.09, 32, "#d8c69a", { capped: true });
  for (let i = 0; i < 9; i++) cloth.box({ size: [0.16 * Math.sqrt(1 - ((i - 4) / 5) ** 2), 0.004, 0.004], position: [-0.11, y + 0.069 + i * 0.0165, 0.082], color: "#7d6a45" });
  const ring = Array.from({ length: 33 }, (_, i) => {
    const angle = (i / 32) * Math.PI * 2;
    return new Vector3(-0.11 + Math.cos(angle) * 0.095, y + 0.135 + Math.sin(angle) * 0.095, 0.08);
  });
  chrome.tube(ring, 0.007, 0.007, 8, "#d9dee0");
  for (const x of [0.05, 0.19]) {
    chrome.tube([new Vector3(x, y + 0.07, 0.074), new Vector3(x, y + 0.07, 0.1)], 0.026, 0.022, 22, "#e6e1d0", { capped: true });
    chrome.box({ size: [0.004, 0.02, 0.003], position: [x, y + 0.08, 0.101], color: "#c9472f" });
  }
  // Handle and aerial
  chrome.tube([-0.2, -0.17, 0, 0.17, 0.2].map((x) => new Vector3(x, y + (Math.abs(x) > 0.18 ? 0.27 : 0.335), 0)), 0.008, 0.008, 8, "#d9dee0");
  chrome.tube([new Vector3(0.22, y + 0.26, -0.05), new Vector3(0.42, y + 0.78, -0.12)], 0.004, 0.0018, 7, "#d9dee0");
  root.add(
    new Mesh(shell.build(), new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.7 })),
    new Mesh(chrome.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.75 })),
    new Mesh(cloth.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 1 })),
  );

  const { canvas, context } = createCanvas(256, 96);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map });
  const dial = new Mesh(new PlaneGeometry(0.19, 0.071), material);
  dial.position.set(0.12, y + 0.148, 0.0765);
  root.add(dial);
  const setOn = (isOn: boolean) => {
    context.fillStyle = isOn ? "#ffdf96" : "#8d8468";
    context.fillRect(0, 0, 256, 96);
    context.fillStyle = "#2a1c12";
    context.textAlign = "center";
    context.font = `400 26px ${gameFont("display")}`;
    context.fillText("WASABI", 128, 34);
    for (let i = 0; i < 21; i++) context.fillRect(16 + i * 11, 48, 2, i % 5 ? 12 : 22);
    context.fillStyle = "#d8321f";
    context.fillRect(isOn ? 158 : 40, 42, 5, 44);
    map.needsUpdate = true;
    material.color = new Color(isOn ? 1.6 : 0.5, isOn ? 1.5 : 0.5, isOn ? 1.3 : 0.5);
  };
  setOn(false);

  root.traverse((part) => {
    part.castShadow = true;
  });
  return { root, setOn };
}
