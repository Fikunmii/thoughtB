import { createElement } from "react";
import Score from "@/components/fidelity/Score";
import SelfTest from "@/components/fidelity/SelfTest";
import Style from "@/components/fidelity/Style";
import Testers from "@/components/fidelity/Testers";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS = [["test", "Self-test", SelfTest], ["style", "Style", Style], ["testers", "Testers", Testers], ["score", "Score", Score]];

/** How close drafts come to the user. It reports, and unlocks nothing. */
export default function VoiceTest() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl px-4 py-6">
        <Tabs defaultValue="test">
          <TabsList aria-label="Voice test sections">
            {TABS.map(([id, label]) => <TabsTrigger key={id} value={id} className="max-md:min-h-11">{label}</TabsTrigger>)}
          </TabsList>
          {TABS.map(([id, , panel]) => <TabsContent key={id} value={id}>{createElement(panel)}</TabsContent>)}
        </Tabs>
      </div>
    </div>
  );
}
