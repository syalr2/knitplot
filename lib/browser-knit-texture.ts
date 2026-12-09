import {
  defaultKnitTexture,
  makeYarnRelief,
  type KnitTexture,
} from "./yarn-material";

const atlasUrl = "/textures/merino-relief.png";
let original: Promise<HTMLImageElement> | undefined;
const canvases = new Map<KnitTexture, Promise<HTMLCanvasElement>>();
const pixels = new Map<KnitTexture, Promise<ImageData>>();

export function loadOriginalKnitTexture() {
  if (original) return original;
  const image = new Image();
  image.src = atlasUrl;
  original = image
    .decode()
    .then(() => image)
    .catch((error) => {
      original = undefined;
      throw error;
    });
  return original;
}

export function loadKnitTextureCanvas(
  texture: KnitTexture = defaultKnitTexture,
) {
  let result = canvases.get(texture);
  if (!result) {
    result = loadOriginalKnitTexture()
      .then((image) => {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Canvas is unavailable.");
        context.drawImage(image, 0, 0);
        const source = context.getImageData(0, 0, canvas.width, canvas.height);
        const material = makeYarnRelief(source, texture);
        source.data.set(material.data);
        context.putImageData(source, 0, 0);
        return canvas;
      })
      .catch((error) => {
        canvases.delete(texture);
        throw error;
      });
    canvases.set(texture, result);
  }
  return result;
}

export function loadKnitTexturePixels(
  texture: KnitTexture = defaultKnitTexture,
) {
  let result = pixels.get(texture);
  if (!result) {
    result = loadKnitTextureCanvas(texture)
      .then((canvas) => {
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas is unavailable.");
        return context.getImageData(0, 0, canvas.width, canvas.height);
      })
      .catch((error) => {
        pixels.delete(texture);
        throw error;
      });
    pixels.set(texture, result);
  }
  return result;
}
