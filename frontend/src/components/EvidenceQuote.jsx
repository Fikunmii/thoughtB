/** A quote from the user's entry: their words, the entry's date and a link to it (DESIGN.md, Evidence). */
export default function EvidenceQuote({ quote, date, onOpen }) {
  return (
    <button type="button" onClick={onOpen} className="flex min-h-11 flex-col text-left text-muted-foreground hover:text-foreground">
      <span className="font-editorial text-lg italic leading-relaxed">“{quote}”</span>
      <span className="text-xs">
        {date ? new Date(date.length === 10 ? `${date}T12:00:00` : date).toLocaleDateString(undefined, { dateStyle: "medium" }) : "Date unknown"}
      </span>
    </button>
  );
}
