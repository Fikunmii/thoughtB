import { Button } from "@/components/ui/button";
import lockup from "@/assets/brand/lockup-light.svg";
import wordmark from "@/assets/brand/wordmark-light.svg";

const TERMS_URL = "https://app.notion.com/p/Terms-and-Privacy-4408b406c41280a59cb8d293997023f3";

const LINK = "flex min-h-11 items-center text-sm text-foreground transition-colors hover:text-primary md:min-h-8";

function Action({ onClick, children }) {
  return (
    <Button type="button" variant="link" onClick={onClick}
      className={`${LINK} h-auto justify-start border-0 px-0 font-normal text-foreground hover:no-underline`}>
      {children}
    </Button>
  );
}

function Column({ title, children }) {
  return (
    <div>
      <h2 className="mb-2 font-sans text-xs font-medium uppercase tracking-wider text-muted-foreground">{title}</h2>
      <ul>{children}</ul>
    </div>
  );
}

export default function SiteFooter({ onNavigate, onSignIn, onGetStarted }) {
  return (
    <footer className="border-t border-border bg-sidebar font-sans">
      <div className="mx-auto max-w-6xl px-5 pt-12 md:px-12 md:pt-16">
        <div className="grid gap-10 md:grid-cols-[1fr_auto] md:gap-16">
          <div>
            <img src={lockup} alt="ThoughtBiography" className="h-6 w-auto" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              A private journal that learns how you think.
            </p>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-8 sm:grid-cols-3 md:gap-x-16">
            <Column title="Product">
              <li><Action onClick={() => onNavigate("how-it-works")}>How it works</Action></li>
              <li><Action onClick={() => onNavigate("features")}>Features</Action></li>
              <li><Action onClick={() => onNavigate("pricing")}>Pricing</Action></li>
            </Column>
            <Column title="Account">
              <li><Action onClick={onSignIn}>Sign in</Action></li>
              <li><Action onClick={onGetStarted}>Start free trial</Action></li>
            </Column>
            <Column title="Company">
              <li><a className={LINK} href="mailto:hello@thoughtbiography.site">Contact</a></li>
              <li><a className={LINK} href="/privacy.html">Privacy</a></li>
              <li><a className={LINK} href={TERMS_URL} target="_blank" rel="noreferrer">Terms</a></li>
            </Column>
          </nav>
        </div>

        <p className="mt-12 border-t border-border py-6 text-xs text-muted-foreground">
          © {new Date().getFullYear()} ThoughtBiography
        </p>

        <img src={wordmark} alt="" aria-hidden="true" className="block w-full pb-8 opacity-5" />
      </div>
    </footer>
  );
}
