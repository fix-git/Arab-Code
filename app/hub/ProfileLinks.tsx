import { socialPaths } from "../../lib/social-paths";
import { ArrowUpRight, Globe, Plus, Trash2, Link2 } from "lucide-react";
import { socialMark } from "../../lib/social-marks";
import {
  type ProfileLinks,
  maxLabel,
  maxURL,
  siteLimit,
  socialLimit,
  webURL,
} from "../../lib/profile-links";
import { useText } from "./Components";

function network(url: string) {
  return socialMark(webURL(url)?.hostname ?? "");
}

function SocialIcon({ id }: { id?: keyof typeof socialPaths }) {
  if (!id) return <Globe aria-hidden="true" />;
  return (
    <svg
      className="ac-social-mark"
      data-network={id}
      aria-hidden="true"
      focusable="false"
      fill="currentColor"
      viewBox="0 0 24 24"
    >
      <path d={socialPaths[id]} />
    </svg>
  );
}

const external = { target: "_blank", rel: "noopener noreferrer nofollow ugc" };
export function PublicLinks({ links }: { links?: ProfileLinks }) {
  if (!links?.sites.length && !links?.social.length) return null;
  return (
    <div className="ac-public-links">
      {links.sites.length > 0 && (
        <div className="ac-link-group">
          {links.sites.map(({ url, label }, i) => (
            <a
              key={i}
              href={url}
              {...external}
              title={url}
              className="ac-project-link"
            >
              <Link2 aria-hidden="true" />
              <bdi>{label}</bdi>
              <ArrowUpRight aria-hidden="true" />
            </a>
          ))}
        </div>
      )}
      {links.social.length > 0 && (
        <div className="ac-link-group">
          {links.social.map((url, i) => {
            const { id, name } = network(url);
            return (
              <a
                key={i}
                href={url}
                title={url}
                {...external}
                className="ac-social-link"
                dir="ltr"
              >
                <SocialIcon id={id} />
                <bdi>{name}</bdi>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function LinkEditor({
  links,
  update,
}: {
  links: ProfileLinks;
  update: (value: ProfileLinks) => void;
}) {
  const { t } = useText();
  const { sites, social } = links;
  function urlInput(
    value: string,
    label: string,
    hint: string,
    onChange: (s: string) => void,
  ) {
    const bad = !!value && !webURL(value);
    return (
      <div className="ac-url">
        <input
          type="text"
          inputMode="url"
          aria-label={label}
          autoCapitalize="none"
          spellCheck={false}
          required
          dir="ltr"
          maxLength={maxURL}
          placeholder={hint}
          value={value}
          aria-invalid={bad}
          onChange={(e) => onChange(e.target.value)}
        />
        {bad && (
          <small>
            {t("أدخل رابط موقع صحيحًا", "Enter a valid website URL")}
          </small>
        )}
      </div>
    );
  }
  function header(
    label: string,
    count: number,
    limit: number,
    add: () => void,
  ) {
    return (
      <div className="ac-between">
        <h3>
          {label}{" "}
          <small dir="ltr">
            {count}/{limit}
          </small>
        </h3>
        <button
          type="button"
          className="ac-soft"
          aria-label={t("إضافة رابط إلى ", "Add link to ") + label}
          disabled={count >= limit}
          onClick={add}
        >
          <Plus />
          {t("إضافة", "Add")}
        </button>
      </div>
    );
  }
  function remove(label: string, action: () => void) {
    return (
      <button
        type="button"
        className="ac-icon"
        aria-label={t("حذف ", "Remove ") + label}
        onClick={action}
      >
        <Trash2 />
      </button>
    );
  }
  return (
    <>
      <section className="ac-link-editor">
        {header(
          t("مواقعي ومشاريعي", "Websites & projects"),
          sites.length,
          siteLimit,
          () => update({ ...links, sites: [...sites, { label: "", url: "" }] }),
        )}
        {sites.length > siteLimit && (
          <small>
            {t(
              `روابطك الحالية محفوظة. لو هتعدّل الروابط، قلّل روابط المواقع والمشاريع إلى ${siteLimit}.`,
              `Your existing links are saved. To edit links, reduce websites and projects to ${siteLimit}.`,
            )}
          </small>
        )}
        {sites.length === 0 && (
          <small>
            {t(
              "أضف زرًا باسم تختاره لكل موقع أو مشروع.",
              "Give each website or project its own button label.",
            )}
          </small>
        )}
        {sites.map((site, i) => {
          const change = (patch: Partial<typeof site>) =>
            update({
              ...links,
              sites: sites.map((s, k) => (k === i ? { ...s, ...patch } : s)),
            });
          const title = t("رابط المشروع ", "Project URL ") + (i + 1);
          return (
            <div className="ac-site-row" key={i}>
              <input
                required
                dir="auto"
                maxLength={maxLabel}
                placeholder={t("اسم الزر", "Button label")}
                aria-label={t("اسم الزر ", "Button label ") + (i + 1)}
                value={site.label}
                onChange={(e) => change({ label: e.target.value })}
              />
              {urlInput(site.url, title, "https://example.com", (url) =>
                change({ url }),
              )}
              {remove(title, () =>
                update({ ...links, sites: sites.filter((_, k) => i !== k) }),
              )}
            </div>
          );
        })}
      </section>
      <section className="ac-link-editor">
        {header(
          t("حسابات التواصل", "Social accounts"),
          social.length,
          socialLimit,
          () => update({ ...links, social: [...social, ""] }),
        )}
        <small>
          {t(
            "الصق رابط حسابك لتظهر أيقونته تلقائيًا.",
            "Paste a profile URL to see its icon automatically.",
          )}
        </small>
        {social.map((url, i) => {
          const { id, name } = network(url),
            title = t("رابط الحساب ", "Social URL ") + (i + 1);
          return (
            <div className="ac-social-row" key={i}>
              <span title={name} className="ac-network">
                <SocialIcon id={id} />
              </span>
              {urlInput(
                url,
                title,
                [
                  "https://github.com/username",
                  "https://x.com/username",
                  "https://linkedin.com/in/username",
                  "https://instagram.com/username",
                ][i],
                (value) =>
                  update({
                    ...links,
                    social: social.map((s, k) => (k === i ? value : s)),
                  }),
              )}
              {remove(title, () =>
                update({ ...links, social: social.filter((_, k) => i !== k) }),
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}
