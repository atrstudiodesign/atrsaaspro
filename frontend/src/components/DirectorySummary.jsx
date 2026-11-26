import { Activity, CheckCircle, FolderKanban, UsersRound, Wallet } from "lucide-react";
import "./archive-directory.css";

const icons = [Activity, Wallet, CheckCircle, UsersRound];
const tones = ["is-active", "is-risk", "is-complete", "is-active"];

export function DirectorySummary({ title, subtitle, metrics, action }) {
  return (
    <section className="projects-list-page" aria-label={title}>
      <div className="project-directory-overview-card archive-directory-overview">
        <div className="project-directory-intro">
          <span className="project-directory-icon"><FolderKanban size={22} /></span>
          <div>
            <span className="project-directory-eyebrow">PROJETOS</span>
            <h2>{title}</h2>
            <p>{subtitle}</p>
            {action}
          </div>
        </div>
        <div className="project-directory-metrics">
          {metrics.map(({ label, value, note }, index) => {
            const Icon = icons[index % icons.length];
            return (
              <div key={label} className="project-directory-metric">
                <span className={`project-directory-metric-icon ${tones[index % tones.length]}`}><Icon size={16} /></span>
                <span className="project-directory-metric-label">{label}</span>
                <strong>{value}</strong>
                <span className="project-directory-metric-note">{note}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
