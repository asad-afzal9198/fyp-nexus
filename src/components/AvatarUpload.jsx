"use client";

// Changes or removes the profile picture

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, Trash2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Avatar } from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";

const SIZE = 320; // stored picture is 320x320

// Crop the photo to a centred square and shrink it in the browser,
// so uploads are small (about 20-40 KB) whatever the original size.
function squareJpeg(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = SIZE;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read this picture"))), "image/jpeg", 0.88);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Couldn't read this picture"));
    };
    img.src = url;
  });
}

export default function AvatarUpload() {
  const { user, updateUser } = useAuth();
  const qc = useQueryClient();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);

  // Checks the chosen picture, makes it small and uploads it
  async function choose(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Choose a picture (JPG, PNG or WebP)");
    if (file.size > 15 * 1024 * 1024) return toast.error("That picture is too large (max 15 MB)");
    setBusy(true);
    try {
      const blob = await squareJpeg(file);
      const fd = new FormData();
      fd.append("file", blob, "avatar.jpg");
      const { data } = await api.post("/auth/avatar", fd);
      updateUser({ avatarUrl: data.avatarUrl });
      qc.invalidateQueries();
      toast.success("Profile picture updated");
    } catch (err) {
      toast.error(err.response ? errorMessage(err) : err.message);
    } finally {
      setBusy(false);
    }
  }

  // Removes the picture
  async function remove() {
    setBusy(true);
    try {
      await api.delete("/auth/avatar");
      updateUser({ avatarUrl: null });
      qc.invalidateQueries();
      toast.success("Profile picture removed");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-4">
      <button type="button" onClick={() => input.current?.click()} disabled={busy} className="group relative shrink-0 rounded-full" aria-label="Change profile picture">
        <Avatar name={user.name} src={user.avatarUrl} size={72} />
        <span className="absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Camera className="h-5 w-5" aria-hidden="true" />
        </span>
      </button>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => input.current?.click()} loading={busy}>
          <Camera className="h-4 w-4" aria-hidden="true" /> {user.avatarUrl ? "Change photo" : "Add photo"}
        </Button>
        {user.avatarUrl && (
          <Button variant="ghost" size="sm" onClick={remove} disabled={busy}>
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
          </Button>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={choose} />
    </div>
  );
}
