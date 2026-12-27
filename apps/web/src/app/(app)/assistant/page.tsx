import { AssistantChat } from "@/components/ai/AssistantChat";
import { Notice, PageHeader } from "@/components/ui/primitives";

export default function AssistantPage() {
  return (
    <>
      <PageHeader title="AI Command Center" description="Ask Gemini to explain supplied AURA reports or clarify market and strategy research concepts." />
      <div className="mb-4">
        <Notice tone="warn">
          AURA currently generates backtest and train/test optimisation reports. It does not generate walk-forward or parameter-stability reports; you can paste an existing report for explanation, but AURA will not invent one.
        </Notice>
      </div>
      <AssistantChat />
    </>
  );
}
