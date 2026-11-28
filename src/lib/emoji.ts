/** Server+client check: exactly one emoji (one grapheme, pictographic, at most 8 code points). */
export function isSingleEmoji(v: unknown): v is string {
  if (typeof v !== "string" || !v || [...v].length > 8) return false;
  const seg = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(v)];
  if (seg.length !== 1) return false;
  return /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]️?⃣)/u.test(v);
}

/** Compact picker data: [emoji, search keywords]. */
export const EMOJI_LIST: [string, string][] = [
  ["😀","grin happy smile"],["😂","laugh lol joy"],["🤣","rofl laugh"],["😊","blush smile"],["😍","love heart eyes"],["🥰","adore love"],["😘","kiss"],["😎","cool sunglasses"],["🤩","star struck wow"],["🥳","party celebrate"],["😏","smirk"],["😭","cry sob"],["😢","sad tear"],["😡","angry mad"],["😱","scream shock"],["😮","wow surprised"],["🤯","mind blown"],["🤔","think hmm"],["🙄","eyeroll"],["😴","sleep tired"],["🤤","drool"],["😬","grimace awkward"],["🥺","pleading"],["😇","angel"],["🤗","hug"],["🤭","oops giggle"],["🫡","salute"],["🫠","melt"],["😈","devil"],["💀","skull dead"],["👻","ghost"],["🤡","clown"],["💩","poop"],["🙈","see no evil monkey"],
  ["👍","thumbs up yes like"],["👎","thumbs down no"],["👏","clap applause"],["🙌","hooray hands"],["🙏","pray thanks please"],["🤝","handshake deal"],["💪","strong flex muscle"],["👀","eyes look"],["🤞","fingers crossed luck"],["✌️","peace victory"],["🤘","rock"],["👌","ok"],["🫶","heart hands"],["👋","wave hello"],["🤙","call me shaka"],["☝️","point up"],["🫵","you point"],
  ["❤️","heart love red"],["🧡","orange heart"],["💛","yellow heart"],["💚","green heart"],["💙","blue heart"],["💜","purple heart"],["🖤","black heart"],["🤍","white heart"],["💔","broken heart"],["💯","hundred perfect"],["💥","boom"],["✨","sparkles"],["⭐","star"],["🌟","glow star"],["🔥","fire hot lit"],["⚡","lightning zap"],["🎉","party tada"],["🎊","confetti"],["🏆","trophy win"],["🥇","gold medal first"],["🎯","bullseye target"],["👑","crown king queen"],["💎","gem diamond"],["🚀","rocket launch"],["🌈","rainbow"],["☀️","sun"],["🌙","moon"],["❄️","snow cold"],["🌊","wave ocean"],
  ["🎮","game controller"],["♟️","chess pawn"],["🎵","music note"],["🎧","headphones"],["🎬","movie film"],["🍿","popcorn"],["📚","books read"],["📖","book"],["🧠","brain smart"],["💡","idea"],["🏃","run"],["🚴","bike cycle"],["⚽","soccer football"],["🏀","basketball"],["🎾","tennis"],["🏋️","lift gym"],["🧘","yoga calm"],["☕","coffee"],["🍕","pizza"],["🍔","burger"],["🍟","fries"],["🌮","taco"],["🍣","sushi"],["🍩","donut"],["🍰","cake"],["🍺","beer"],["🍷","wine"],["🥂","cheers"],["🐶","dog"],["🐱","cat"],["🦄","unicorn"],["🐐","goat greatest"],["🦁","lion"],["🐸","frog"],["🐢","turtle"],["🦋","butterfly"],["🌸","blossom flower"],["🌹","rose"],["🌱","seedling grow"],["🍀","clover luck"],
  ["✅","check done"],["❌","cross no"],["❓","question"],["❗","exclamation"],["💤","zzz"],["🚨","siren alert"],["🔔","bell"],["📈","chart up growth"],["📉","chart down"],["🧊","ice"],["🫡","salute respect"],["🤌","chef kiss italian"],["🥹","touched grateful"],["😤","triumph huff"],["🫣","peek"],["🤓","nerd"],["🥵","hot"],["🥶","cold freezing"],["🤮","sick"],["🫂","hug support"],
];
