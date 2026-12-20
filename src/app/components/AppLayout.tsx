"use client";

import React, { useState, useSyncExternalStore } from "react";
import { Dashboard } from "./Dashboard";
import Title from "./Ttitle";
import Deposit from "./Deposit";
import { icons, Menu, Globe, Check } from "lucide-react";
import { useGetExplorerLink } from "@/hooks/Explorer";
import Ickb from "./Ickb";
import { CollectableDot } from "./IckbCollectableDot";
import { IckbTitle } from "./IckbTitle";
import { useTranslation } from "react-i18next";
import { SUPPORTED_LANGUAGES, SupportedLanguage } from "@/i18n/config";
import LanguageSwitcher from "./LanguageSwitcher";
import Transfer from "./Transfer";
import { ccc } from "@ckb-ccc/connector-react";
import { identityKey, useIckbState } from "@/cores/ickb";

function NavIcon({ icon, iconName, dot }: { icon: keyof typeof icons; iconName?: string; dot?: boolean }) {
  const Icon = icons[icon];
  return (
    <span className="relative flex">
      {iconName ? <img src={"/svg/icon-" + iconName + ".svg"} alt={iconName} className={iconName === "ickb" ? "w-8 h-8" : "w-7 h-7"} /> : <Icon className="w-7 h-7" />}
      {dot && <CollectableDot className="top-0 right-0 ring-gray-950" />}
    </span>
  );
}

function NavItem({
  icon,
  label,
  isActive,
  onClick,
  iconName,
  note
}: {
  icon: keyof typeof icons;
  iconName?: string;
  label: string;
  isActive?: boolean;
  onClick?: () => void;
  note?: string;
}) {
  return (
    <li
      className={`flex flex-col cursor-pointer flex-grow min-w-14 py-2 items-center  justify-center hover:bg-gray-700 hover:border-b-2 lg:border-l-2 lg:hover:border-b-0 lg:hover:border-l-2 hover:border-cyan-500 ${isActive ? "bg-gray-700 border-b-2 lg:border-b-0 lg:border-l-2 border-cyan-500" : "border-gray-950"
        }`}
      onClick={onClick}
    >
      <NavIcon icon={icon} iconName={iconName} dot={!!note} />

      <p className="font-work-sans text-xs transform scale-75">{label}{note && <span className="sr-only"> {note}</span>}</p>
    </li>
  );
}

function NavItemMobile({
  iconName,
  icon,
  label,
  isActive,
  onClick,
  note,
}: {
  iconName?: string;
  icon: keyof typeof icons;
  label: string;
  isActive?: boolean;
  onClick?: () => void;
  note?: string;
}) {
  return (
    <li
      className={`flex flex-grow cursor-pointer min-w-14 pl-6 py-2 items-center border-cyan-500 ${isActive ? "bg-gray-700 border-b-2 lg:border-b-0 lg:border-l-2" : ""
        }`}
      onClick={onClick}
    >
      <NavIcon icon={icon} iconName={iconName} dot={!!note} />
      <p className="font-work-sans transform scale-75">{label}{note && <span className="sr-only"> {note}</span>}</p>
    </li>
  );
}

// The pages a URL hash opens; any other hash, or none, opens the Dashboard and is left as it is.
const PAGES = ["dashboard", "deposit", "transfer", "ickb"];
const pageOfHash = () => {
  const page = location.hash.slice(1);
  return PAGES.includes(page) ? page : "dashboard";
};
const onHashChange = (change: () => void) => {
  addEventListener("hashchange", change);
  return () => removeEventListener("hashchange", change);
};

const AppLayout: React.FC = () => {
  // The page is the URL hash, so a link or reload opens it. AppLayout renders only once a wallet
  // is connected, so it is never server-rendered and its first render already reads the hash.
  const currentPage = useSyncExternalStore(onHashChange, pageOfHash, () => "dashboard");
  // Setting location.hash, not history.pushState: it also fires hashchange, so the URL stays the
  // only state. Pushed, so Back returns to the previous tab.
  const setCurrentPage = (page: string) => {
    location.hash = page;
  };
  const [isOpen, setIsOpen] = useState(false);
  const { index } = useGetExplorerLink();
  const { t, i18n } = useTranslation();
  const signer = ccc.useSigner();
  // Read here, so the dot shows on whichever page the app opens.
  const { data: ickbState } = useIckbState();
  const ickbNote = ickbState?.hasCollectable ? t("ickbOrderItem.all") : undefined;
  const currentLang = (Object.keys(SUPPORTED_LANGUAGES).includes(i18n.language) ? i18n.language : "en") as SupportedLanguage;

  const getTitle = () => {
    switch (currentPage) {
      case "dashboard":
        return t("common.dashboard");
      case "deposit":
        return t("common.deposit");
      case "transfer":
        return t("common.transfer");
      case "ickb":
        return <IckbTitle />;
      default:
        return currentPage.charAt(0).toUpperCase() + currentPage.slice(1);
    }
  };

  const renderContent = () => {
    switch (currentPage) {
      case "dashboard":
        return <Dashboard setCurrentPage={setCurrentPage} />;
      case "deposit":
        return <Deposit />;
      case "transfer":
        // Keyed by signer: its balances, typed amount and pending Max belong to one account.
        return <Transfer key={identityKey(signer)} />;
      case "ickb":
        // Keyed by signer: its preview and typed amount belong to one account.
        return <Ickb key={identityKey(signer)} />;
    }
  };

  return (
    <div className="flex flex-col sm:flex-row sm:h-screen bg-gray-950 text-white">
      <aside className="bg-gray-950 px-0 pt-8 pb-4 border-r border-white-200 sm:flex flex-col items-stretch hidden">
        <div className="mb-6 flex justify-center items-center">
          <img src="./svg/plain-icon.svg" alt="logo" className="w-12 h-12" />
        </div>
        <nav className="flex items-stretch flex-grow w-16">
          <ul className="flex gap-2 flex-col items-stretch justify-between flex-grow">
            <div className="flex flex-col items-stretch gap-2">
              <NavItem
                icon="House"
                label={t("common.dashboard")}
                isActive={currentPage === "dashboard"}
                onClick={() => setCurrentPage("dashboard")}
              />
              <NavItem
                icon="Send"
                label={t("common.transfer")}
                isActive={currentPage === "transfer"}
                onClick={() => setCurrentPage("transfer")}
              />
              <NavItem
                icon="Download"
                label={t("common.deposit")}
                isActive={currentPage === "deposit"}
                onClick={() => setCurrentPage("deposit")}
              />
              <NavItem
                iconName="ickb"
                icon="ChartBarBig"
                label={t("common.ickb")}
                isActive={currentPage === "ickb"}
                onClick={() => setCurrentPage("ickb")}
                note={ickbNote}
              />
              <NavItem
                icon="ChartBarBig"
                label={t("common.explore")}
                onClick={() => window.open(`${index}/nervosdao`, "_blank")}
              />
              <NavItem
                iconName="omiga"
                icon="Store"
                label={t("common.omiga")}
                onClick={() => window.open("https://omiga.io", "_blank")}
              />
            </div>
            <div className="flex flex-col items-stretch gap-2">
              <NavItem
                icon="CodeXml"
                label={t("common.source")}
                onClick={() => window.open("https://github.com/ckb-devrel/nervdao", "_blank")}
              />
            </div>
          </ul>
        </nav>
      </aside>
      <aside className="bg-gray-950 border-b border-white-200 flex flex-col items-stretch sm:hidden">
        <div className="mx-4 py-2 flex justify-between items-center">
          <img src="./svg/plain-icon.svg" alt="logo" className="w-10 h-10" />
          <div className="flex items-center gap-2">
            <span className="relative flex">
              <Menu
                className="w-8 h-8 cursor-pointer"
                onClick={() => setIsOpen(!isOpen)}
              />
              {ickbNote && !isOpen && <CollectableDot className="top-0 right-0 ring-gray-950" />}
            </span>
          </div>
        </div>
        {isOpen ? (
          <nav className="flex flex-col items-stretch flex-grow py-2">
            <ul className="flex gap-2 flex-col items-stretch justify-between flex-grow">
              <NavItemMobile
                icon="House"
                label={t("common.dashboard")}
                isActive={currentPage === "dashboard"}
                onClick={() => setCurrentPage("dashboard")}
              />
              <NavItemMobile
                icon="Send"
                label={t("common.transfer")}
                isActive={currentPage === "transfer"}
                onClick={() => setCurrentPage("transfer")}
              />
              <NavItemMobile
                icon="Download"
                label={t("common.deposit")}
                isActive={currentPage === "deposit"}
                onClick={() => setCurrentPage("deposit")}
              />
               <NavItemMobile
                iconName="ickb"
                icon="ChartBarBig"
                label={t("common.ickb")}
                isActive={currentPage === "ickb"}
                onClick={() => setCurrentPage("ickb")}
                note={ickbNote}
              />
              <NavItemMobile
                icon="ChartBarBig"
                label={t("common.explore")}
                onClick={() => window.open(`${index}/nervosdao`, "_blank")}
              />
              <NavItemMobile
                iconName="omiga"
                icon="Store"
                label={t("common.omiga")}
                onClick={() => window.open("https://omiga.io", "_blank")}
              />
              <NavItemMobile
                icon="CodeXml"
                label={t("common.source")}
                onClick={() => window.open("https://github.com/ckb-devrel/nervdao", "_blank")}
              />
            </ul>
            <div className="border-t border-white/10 mt-2 pt-4 px-6 pb-4">
              <div className="flex items-center gap-1.5 text-white/50 text-sm mb-3 justify-center">
                <Globe className="w-4 h-4" />
                <span>{t("common.language")}</span>
              </div>
              <div className="flex gap-3">
                {(Object.keys(SUPPORTED_LANGUAGES) as SupportedLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    onClick={() => i18n.changeLanguage(lang)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-sm transition-colors border ${
                      lang === currentLang
                        ? "border-cyan-400 text-white bg-[#00FAED1F]"
                        : "border-white/20 text-white/60 bg-white/5"
                    }`}
                  >
                    {lang === currentLang && <Check className="w-3.5 h-3.5" />}
                    {SUPPORTED_LANGUAGES[lang]}
                  </button>
                ))}
              </div>
            </div>
          </nav>
        ) : undefined}
      </aside>
      <main className="flex-1 flex flex-col py-8 px-4 lg:px-8 overflow-auto">
        <Title languageSwitcher={<LanguageSwitcher />}>{getTitle()}</Title>
        {renderContent()}
      </main>
    </div>
  );
};

export default AppLayout;
