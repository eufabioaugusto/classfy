async function loadImage(url: string) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return image;
}

export async function composeCourseCard(photoUrl: string, titleUrl: string) {
  const [photo, title] = await Promise.all([loadImage(photoUrl), loadImage(titleUrl)]);
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 900;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível montar a capa.");
  const scale = Math.max(canvas.width / photo.width, canvas.height / photo.height);
  const width = photo.width * scale;
  const height = photo.height * scale;
  ctx.drawImage(photo, canvas.width - width, (canvas.height - height) * .25, width, height);
  const shade = ctx.createLinearGradient(0, 0, canvas.width, 0);
  shade.addColorStop(0, "rgba(8,9,11,.9)");
  shade.addColorStop(.4, "rgba(8,9,11,.65)");
  shade.addColorStop(.7, "rgba(8,9,11,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const inset = canvas.width * 0.05;
  const fit = Math.min((canvas.width / 2 - inset) / title.width, canvas.height / title.height);
  ctx.drawImage(title, inset, (canvas.height - title.height * fit) / 2, title.width * fit, title.height * fit);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Não foi possível gerar a capa.")), "image/jpeg", .92);
  });
}
