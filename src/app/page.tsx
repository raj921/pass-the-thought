import { Enter, SampleRing } from "@/components/home";

const LESSON = [
  ["Pass it", "Type how a story starts. A half-finished thought goes around the room, and each lap adds a word. Nobody wrote the story, and nobody can see the whole AI."],
  ["Break it", "Ask someone to close their phone. The story stops, their part moves to someone else, and it picks up at the same word."],
  ["Bend it", "Tap any word to see what the AI nearly said and how likely each was. Choose another, and the story goes a new way."],
];

const FACTS = [
  ["Is it a real language model?", "Yes. It's stories15M by Andrej Karpathy, a 15 million number model trained on simple children's stories. It's about the smallest one that writes full sentences, so expect charm and some nonsense."],
  ["Where does the AI run?", "On the devices in the circle. The server passes the thought along and keeps track of who holds what. It never runs the model."],
  ["What do you collect?", "No accounts and no names. Everyone gets an animal. The opening line and the story are saved with the circle, and anyone with its code can read them."],
  ["How many people can join?", "One to 40. Up to 13 hold a part, and the rest are ready to step in when someone leaves."],
];

export default function Home() {
  return (
    <main className="mx-auto flex max-w-[1152px] flex-col gap-8 px-2 pb-8 sm:px-4">
      <section className="grid items-center gap-4 pt-2 lg:grid-cols-2 lg:gap-6">
        <div className="flex flex-col gap-3">
          <h1 className="text-3xl">Your class is the AI</h1>
          <p className="max-w-[56ch] text-lg text-quiet">
            Each phone in the room holds a piece of a real language model. Pass a thought around the
            circle, and together you tell a story that none of you could tell alone.
          </p>
          <Enter />
        </div>
        <SampleRing />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl">A lesson in three moves</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {LESSON.map(([title, text]) => (
            <li key={title} className="border-t-2 pt-2">
              <h3 className="text-xl">{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl">Questions a teacher would ask</h2>
        <dl className="grid gap-x-6 gap-y-3 md:grid-cols-2">
          {FACTS.map(([q, a]) => (
            <div key={q}>
              <dt className="text-lg font-bold">{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
