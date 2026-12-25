import type { Request, Response } from "express";

export async function uploadImageToImgbb(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const apiKey = process.env.IMGBB_API_KEY?.trim();
    if (!apiKey) {
      res.status(500).json({
        success: false,
        message: "IMGBB_API_KEY is not configured on the server.",
      });
      return;
    }

    const rawImage = String(req.body?.image ?? "").trim();
    if (!rawImage) {
      res.status(400).json({
        success: false,
        message: "Image data is required.",
      });
      return;
    }

    const base64 = rawImage.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");

    const formBody = new URLSearchParams();
    formBody.append("image", base64);
    if (req.body?.name) {
      formBody.append("name", String(req.body.name));
    }

    const response = await fetch(
      `https://api.imgbb.com/1/upload?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formBody.toString(),
      }
    );

    const data = (await response.json()) as {
      success?: boolean;
      data?: { url?: string; display_url?: string; delete_url?: string };
      error?: { message?: string };
    };

    if (!response.ok || !data.success || !data.data) {
      res.status(response.status || 502).json({
        success: false,
        message: data.error?.message || "Failed to upload image to ImageBB.",
      });
      return;
    }

    res.json({
      success: true,
      data: {
        url: data.data.display_url || data.data.url,
        deleteUrl: data.data.delete_url,
      },
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Failed to upload image.",
    });
  }
}
