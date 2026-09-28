import mammoth from "mammoth";

export interface DocxParseResult {
  text: string;
  images: string[];
}

export async function parseDocxBuffer(buffer: Buffer): Promise<DocxParseResult> {
  const images: string[] = [];

  try {
    const result = await mammoth.convertToHtml(
      { buffer },
      {
        convertImage: (mammoth.images as any)?.imgElement
          ? (mammoth.images as any).imgElement((element: any) => {
              return element.read("base64").then((imageBuffer: any) => {
                const src = `data:${element.contentType};base64,${imageBuffer}`;
                images.push(src);
                return { src };
              });
            })
          : undefined,
      }
    );

    let text = result.value
      .replace(/<\/p>/gi, "\n")
      .replace(/<br\s*[\/]?>/gi, "\n")
      .replace(/<[^>]+>/g, "");

    if (!text.trim()) {
      const rawResult = await mammoth.extractRawText({ buffer });
      text = rawResult.value;
    }

    return {
      text,
      images,
    };
  } catch (err) {
    const rawResult = await mammoth.extractRawText({ buffer });
    return {
      text: rawResult.value,
      images: [],
    };
  }
}
