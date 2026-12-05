import instagram from "./brands/instagram.svg";
import facebook from "./brands/facebook.svg";
import tiktok from "./brands/tiktok.svg";
import linkedin from "./brands/linkedin.svg";
import googleBusiness from "./brands/googlemybusiness.svg";

const icons = { instagram, facebook, tiktok, linkedin, google_business: googleBusiness };
export const channelLabels = {
  instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok",
  linkedin: "LinkedIn", google_business: "Perfil da Empresa no Google",
};

export function SocialChannel({ channel }) {
  return <span className="social-channel">
    {icons[channel] && <span className="social-channel-mark"><img src={icons[channel]} alt="" width="13" height="13"/></span>}
    {channelLabels[channel] || channel}
  </span>;
}
