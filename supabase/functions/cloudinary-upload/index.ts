import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Security Batch A (H-02): require a valid Supabase user JWT before
    // accepting any upload (same auth.getUser() pattern as
    // upload-payment-proof). Previously anyone could upload arbitrary
    // files into the owner's Cloudinary account.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ success: false, error: "Unauthorized - please log in again" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const CLOUDINARY_CLOUD_NAME = Deno.env.get("CLOUDINARY_CLOUD_NAME");
    const CLOUDINARY_UPLOAD_PRESET = Deno.env.get("CLOUDINARY_UPLOAD_PRESET");

    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
      console.error("Missing Cloudinary config:", {
        hasCloudName: !!CLOUDINARY_CLOUD_NAME,
        hasPreset: !!CLOUDINARY_UPLOAD_PRESET
      });
      throw new Error("Cloudinary configuration missing");
    }

    const contentType = req.headers.get("content-type") || "";
    console.log("Request content-type:", contentType);

    let fileBlob: Blob;

    // Handle both FormData and JSON requests
    if (contentType.includes("multipart/form-data")) {
      // FormData upload (preferred for mobile)
      const formData = await req.formData();
      const file = formData.get("file");

      if (!file || !(file instanceof File)) {
        throw new Error("No file provided in FormData");
      }

      fileBlob = file;
      console.log("FormData upload:", { size: file.size, type: file.type });
    } else {
      // JSON with base64 (fallback)
      const { file, fileName: jsonFileName, contentType: fileContentType } = await req.json();

      if (!file || !jsonFileName) {
        throw new Error("Missing file or fileName in JSON");
      }

      // Decode base64 file
      const binaryStr = atob(file);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }

      fileBlob = new Blob([bytes], { type: fileContentType || "image/jpeg" });
      console.log("Base64 upload:", { size: fileBlob.size });
    }

    // Security Batch A (H-02): images only, 10MB cap. The declared type is
    // checked here and the Cloudinary image/upload endpoint below enforces
    // the real format server-side.
    if (fileBlob.type && !fileBlob.type.startsWith("image/")) {
      return new Response(
        JSON.stringify({ success: false, error: "Only images are allowed" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (fileBlob.size > MAX_FILE_SIZE) {
      return new Response(
        JSON.stringify({ success: false, error: "File too large. Maximum 10MB" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Security Batch A (H-02): server-generated public_id under the caller's
    // own folder. The caller-supplied fileName/public_id is ignored so
    // uploads cannot overwrite or squat on arbitrary public_ids.
    const publicId = `uploads/${user.id}/${Date.now()}`;

    // Create form data for Cloudinary
    const cloudinaryFormData = new FormData();
    cloudinaryFormData.append("file", fileBlob);
    cloudinaryFormData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    cloudinaryFormData.append("public_id", publicId);

    console.log("Uploading to Cloudinary...");

    // Upload to Cloudinary (image endpoint, not auto, so non-images are
    // rejected by Cloudinary itself as a second layer)
    const cloudinaryResponse = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
      {
        method: "POST",
        body: cloudinaryFormData,
      }
    );

    if (!cloudinaryResponse.ok) {
      const errorData = await cloudinaryResponse.json().catch(() => ({}));
      console.error("Cloudinary error:", cloudinaryResponse.status, errorData);
      throw new Error(errorData.error?.message || "Cloudinary upload failed");
    }

    const result = await cloudinaryResponse.json();
    console.log("Cloudinary success:", result.secure_url);

    return new Response(
      JSON.stringify({
        success: true,
        url: result.secure_url,
        publicId: result.public_id
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200
      }
    );
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : "Upload failed";
    console.error("Upload error:", errorMessage);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400
      }
    );
  }
});
