export async function viewerPixelReport(snapshot, engineCall) {
  const element = document.querySelector('.canvas-stage .composition-frame');
  if (!element || !snapshot.comp) return null;
  const read = async (source) => {
    if (source instanceof HTMLCanvasElement) return source.getContext("2d").getImageData(0,0,source.width,source.height);
    await source.decode();
    const canvas = document.createElement("canvas"); canvas.width=source.naturalWidth; canvas.height=source.naturalHeight;
    canvas.getContext("2d").drawImage(source,0,0);
    return canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height);
  };
  const actual = await read(element);
  const reference = new Image(); reference.src=(await engineCall("l8.frame",{time:snapshot.project.time,maxSide:Math.max(actual.width,actual.height)})).src;
  const expected = await read(reference);
  const describe = (pixels) => ({ width:pixels.width,height:pixels.height,counts:snapshot.viewer.map((layer) => {
    const xs=layer.quad.map((point) => point[0]),ys=layer.quad.map((point) => point[1]);
    const left=Math.max(0,Math.floor(Math.min(...xs)*pixels.width/snapshot.comp.width)),right=Math.min(pixels.width,Math.ceil(Math.max(...xs)*pixels.width/snapshot.comp.width));
    const top=Math.max(0,Math.floor(Math.min(...ys)*pixels.height/snapshot.comp.height)),bottom=Math.min(pixels.height,Math.ceil(Math.max(...ys)*pixels.height/snapshot.comp.height));
    let ink=0;
    for(let y=top;y<bottom;y++) for(let x=left;x<right;x++) { const at=(y*pixels.width+x)*4; if(pixels.data[at+3]&&Math.max(pixels.data[at],pixels.data[at+1],pixels.data[at+2])>30) ink++; }
    return {id:layer.id,text:layer.text,ink};
  }) });
  return { source:element.tagName,equal:actual.width===expected.width&&actual.height===expected.height&&actual.data.every((value,index)=>value===expected.data[index]),actual:describe(actual),expected:describe(expected) };
}
