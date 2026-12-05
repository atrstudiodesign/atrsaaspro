import { useState } from "react";
import { ExternalLink, Image } from "lucide-react";
import { ActionDialog } from "@/features/google-actions/ActionDialog";
import { artworkType } from "./artwork.mjs";

export function ArtworkDialog({ title, url, onDismiss }) {
  const [failed, setFailed] = useState(false);
  const type = artworkType(url);
  return <ActionDialog wide animateExit className="social-dialog" title="Visualizar arte" description={title} onDismiss={onDismiss}>
    <div className="social-art-preview">
      {!failed && type === "image" && <img src={url} alt={`Arte de ${title}`} referrerPolicy="no-referrer" onError={() => setFailed(true)}/>}
      {!failed && type === "video" && <video src={url} controls preload="metadata" onError={() => setFailed(true)}/>}
      {(failed || type === "link") && <p><Image size={16} aria-hidden="true"/>Abra o arquivo no serviço de origem para visualizar.</p>}
      <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true"/> Abrir arquivo original</a>
    </div>
  </ActionDialog>;
}
