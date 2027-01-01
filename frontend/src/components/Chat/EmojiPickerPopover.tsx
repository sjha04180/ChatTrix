import { SearchIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";

const EMOJI_CATEGORIES: { name: string; emojis: { char: string; keywords: string }[] }[] = [
  {
    name: "Smileys",
    emojis: [
      { char: "😀", keywords: "smile happy grin" },
      { char: "😃", keywords: "smile happy joy" },
      { char: "😄", keywords: "laugh happy" },
      { char: "😁", keywords: "grin beam" },
      { char: "😂", keywords: "laugh tears funny lol" },
      { char: "🤣", keywords: "rofl laugh funny" },
      { char: "😊", keywords: "blush warm smile" },
      { char: "😇", keywords: "angel halo" },
      { char: "😉", keywords: "wink" },
      { char: "😍", keywords: "love heart eyes" },
      { char: "🥰", keywords: "love hearts adore" },
      { char: "😘", keywords: "kiss love" },
      { char: "😎", keywords: "cool sunglasses" },
      { char: "🤩", keywords: "star excited wow" },
      { char: "🥳", keywords: "party celebrate" },
      { char: "🤔", keywords: "think hmm" },
      { char: "🤨", keywords: "skeptical raised eyebrow" },
      { char: "😐", keywords: "neutral meh" },
      { char: "🙄", keywords: "eye roll" },
      { char: "😮", keywords: "wow surprised gasp" },
      { char: "😲", keywords: "shocked amazed" },
      { char: "😳", keywords: "blush embarrassed" },
      { char: "🥺", keywords: "pleading cute" },
      { char: "😢", keywords: "sad cry tear" },
      { char: "😭", keywords: "sob crying tears" },
      { char: "😤", keywords: "steam angry" },
      { char: "😡", keywords: "angry mad" },
      { char: "🤯", keywords: "mind blown" },
      { char: "😴", keywords: "sleep tired" },
      { char: "🤗", keywords: "hug warm" },
      { char: "🤫", keywords: "shh quiet secret" },
      { char: "🤭", keywords: "giggle oops" },
    ],
  },
  {
    name: "Gestures & People",
    emojis: [
      { char: "👍", keywords: "thumbs up ok yes like" },
      { char: "👎", keywords: "thumbs down no dislike" },
      { char: "👌", keywords: "ok perfect nice" },
      { char: "✌️", keywords: "peace victory" },
      { char: "🤞", keywords: "fingers crossed luck" },
      { char: "🤟", keywords: "love you hand" },
      { char: "👏", keywords: "clap applause bravo" },
      { char: "🙌", keywords: "hands celebrate hooray" },
      { char: "🙏", keywords: "pray thanks please namaste" },
      { char: "🤝", keywords: "handshake deal agree" },
      { char: "💪", keywords: "strong flex muscle" },
      { char: "🫡", keywords: "salute respect" },
      { char: "👀", keywords: "eyes look watch" },
      { char: "👋", keywords: "wave hi hello bye" },
      { char: "🫶", keywords: "heart hands love" },
      { char: "☝️", keywords: "point up idea" },
    ],
  },
  {
    name: "Hearts & Symbols",
    emojis: [
      { char: "❤️", keywords: "red heart love" },
      { char: "🧡", keywords: "orange heart" },
      { char: "💛", keywords: "yellow heart" },
      { char: "💚", keywords: "green heart" },
      { char: "💙", keywords: "blue heart" },
      { char: "💜", keywords: "purple heart" },
      { char: "🖤", keywords: "black heart" },
      { char: "🤍", keywords: "white heart" },
      { char: "💔", keywords: "broken heart sad" },
      { char: "❣️", keywords: "heart exclamation" },
      { char: "💯", keywords: "hundred perfect 100" },
      { char: "✨", keywords: "sparkles shine magic" },
      { char: "🔥", keywords: "fire lit hot" },
      { char: "⭐", keywords: "star favorite" },
      { char: "🌟", keywords: "glowing star" },
      { char: "💥", keywords: "boom explosion" },
    ],
  },
  {
    name: "Fun & Objects",
    emojis: [
      { char: "🎉", keywords: "party confetti celebrate" },
      { char: "🎊", keywords: "confetti celebration" },
      { char: "🚀", keywords: "rocket launch fast" },
      { char: "⚡", keywords: "lightning fast energy" },
      { char: "☕", keywords: "coffee tea drink" },
      { char: "🍕", keywords: "pizza food" },
      { char: "🎂", keywords: "cake birthday" },
      { char: "🏆", keywords: "trophy win award" },
      { char: "🎯", keywords: "target bullseye goal" },
      { char: "💡", keywords: "idea lightbulb" },
      { char: "🎵", keywords: "music note" },
      { char: "📸", keywords: "camera photo" },
      { char: "✅", keywords: "check done yes" },
      { char: "❌", keywords: "cross no cancel" },
      { char: "❓", keywords: "question" },
      { char: "💬", keywords: "chat bubble message" },
    ],
  },
];

export interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  onClose?: () => void;
  activeEmoji?: string | null;
}

export function EmojiPickerPopover({
  onSelect,
  onClose,
  activeEmoji,
}: EmojiPickerPopoverProps) {
  const [query, setQuery] = useState("");

  const filteredCategories = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return EMOJI_CATEGORIES;

    return EMOJI_CATEGORIES.map((category) => ({
      ...category,
      emojis: category.emojis.filter(
        (item) =>
          item.keywords.includes(normalized) ||
          category.name.toLowerCase().includes(normalized),
      ),
    })).filter((category) => category.emojis.length > 0);
  }, [query]);

  return (
    <div
      className="glass-modal w-72 max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-white/12 bg-[#232326] text-foreground shadow-2xl shadow-black/50"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        <SearchIcon className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search emoji..."
          autoFocus
          className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
        />
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emoji picker"
            className="rounded-md p-0.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <XIcon className="size-3.5" />
          </button>
        ) : null}
      </div>

      <div className="max-h-56 space-y-3 overflow-y-auto p-2.5">
        {filteredCategories.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-400">No emojis match "{query}".</p>
        ) : (
          filteredCategories.map((category) => (
            <div key={category.name}>
              <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                {category.name}
              </p>
              <div className="grid grid-cols-8 gap-1">
                {category.emojis.map(({ char }) => {
                  const isActive = activeEmoji === char;
                  return (
                    <button
                      key={char}
                      type="button"
                      onClick={() => onSelect(char)}
                      aria-label={`React with ${char}`}
                      className={[
                        "flex size-8 items-center justify-center rounded-lg text-lg transition-transform hover:scale-115 hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-accent",
                        isActive ? "bg-accent/25 ring-1 ring-accent" : "",
                      ].join(" ")}
                    >
                      {char}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
