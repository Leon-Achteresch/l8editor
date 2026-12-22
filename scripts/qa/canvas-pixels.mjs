export function playbackShowsPixels(canvas) {
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      observer.disconnect();
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const context = copy.getContext("2d");
      context.drawImage(canvas, 0, 0);
      resolve(context.getImageData(0, 0, copy.width, copy.height).data.some((value, index) => index % 4 !== 3 && value > 30));
    });
    observer.observe(canvas, { attributes: true, attributeFilter: ["data-frame"] });
  });
}
