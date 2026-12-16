"use client";
const testimonials = [
  {
    "quote": "I've been testing Cap.so for no other reason than some old habits die hard for this former software analyst. Whew that UI is so polished and crispy. Between the open source code, self hosted vids, editing features and price point -- gone give Loom some competition 🤞🏽",
    "name": "Olivia",
    "handle": "@olivialawson.co",
    "img": "https://assets.21st.dev/42nd/studio/e1f11792b2d3a11f01e7ac0102ec4c8af6573490b54790e83436092c6e0ba8d5/assets/portrait-0.webp",
    "href": "https://www.threads.com/@olivialawson.co/post/DIj1kOfpPgX"
  },
  {
    "quote": "Such a great Open source project. I will never install OBS again",
    "name": "CJ",
    "handle": "@cjkihl",
    "img": "https://assets.21st.dev/42nd/studio/e1f11792b2d3a11f01e7ac0102ec4c8af6573490b54790e83436092c6e0ba8d5/assets/portrait-1.webp",
    "href": "https://x.com/cjkihl/status/1850367930464379226"
  },
  {
    "quote": "I've been looking for *ages* for a screen recording app that does the job + allows to zoom in/out easily and @Cap is AWESOME!\n\nFree, cross-platform, fully-featured, open-source. I mean...unless you love spending +$200 for recording your screen, use Cap!",
    "name": "evening kid",
    "handle": "@eveningkid",
    "img": "https://assets.21st.dev/42nd/studio/e1f11792b2d3a11f01e7ac0102ec4c8af6573490b54790e83436092c6e0ba8d5/assets/portrait-2.webp",
    "href": "https://x.com/eveningkid/status/1916136666898813076"
  },
  {
    "quote": "Tip for people that need to make screen recordings: Cap is the open source alternative to Loom. Lightweight, powerful, and stunning. Record and share in seconds.",
    "name": "Roger Mattos",
    "handle": "@_rogermattos",
    "img": "https://assets.21st.dev/42nd/studio/e1f11792b2d3a11f01e7ac0102ec4c8af6573490b54790e83436092c6e0ba8d5/assets/portrait-3.webp",
    "href": "https://x.com/_rogermattos/status/1844398522650722596"
  },
  {
    "quote": "No brainer instant purchase this morning: was looking for a solid screen recorder, for my new MacBook Pro,  gave @cap a try, got myself a license within 10 mins — flawless UX sometimes speaks louder than lengthy marketer's words !",
    "name": "Greg_Ld",
    "handle": "@Greg__LD",
    "img": "https://assets.21st.dev/42nd/studio/e1f11792b2d3a11f01e7ac0102ec4c8af6573490b54790e83436092c6e0ba8d5/assets/portrait-4.webp",
    "href": "https://x.com/Greg__LD/status/1913515902139523366"
  },
  {
    "quote": "Used @cap. Holy smokes this product delivers and it delivers hard The whole experience from recording to the editor part is pretty sweet",
    "name": "Rohith Gilla",
    "handle": "@gillarohith",
    "img": "https://assets.21st.dev/42nd/studio/e1f11792b2d3a11f01e7ac0102ec4c8af6573490b54790e83436092c6e0ba8d5/assets/portrait-5.webp",
    "href": "https://x.com/gillarohith/status/1843895676142530789"
  },
  {
    "quote": "hey @richiemcilroy , cap is hands down one of the best oss i've used, so much so i've uninstalled loom and screen studio  :)  can you please bring up the video cut and  playback speed adjust feature soon , can't wait to try it on, you guys are doing great cheers!",
    "name": "Hrushi",
    "handle": "@BorhadeHrushi",
    "img": "https://assets.21st.dev/42nd/studio/e1f11792b2d3a11f01e7ac0102ec4c8af6573490b54790e83436092c6e0ba8d5/assets/portrait-6.webp",
    "href": "https://x.com/BorhadeHrushi/status/1915477348549615816"
  },
  {
    "quote": "Tried @Cap v 0.3.beta and found an issue while exporting video.\n\nWrote to @richiemcilroy about the problem and ~40 mins later the issue is fixed.\n\nI'm sold. Checkout Cap.so",
    "name": "Bilal Budhani",
    "handle": "@BilalBudhani",
    "img": "https://assets.21st.dev/42nd/studio/e1f11792b2d3a11f01e7ac0102ec4c8af6573490b54790e83436092c6e0ba8d5/assets/portrait-7.webp",
    "href": "https://x.com/BilalBudhani/status/1842198507756675104"
  },
  {
    "quote": "Self-hosted Loom. The future is awesome 👉🏽",
    "name": "diana",
    "handle": "@pixelswithin",
    "img": "https://assets.21st.dev/42nd/studio/e1f11792b2d3a11f01e7ac0102ec4c8af6573490b54790e83436092c6e0ba8d5/assets/portrait-8.webp",
    "href": "https://x.com/pixelswithin/status/1883344509121257704"
  }
];

export default function App() {
  return <main className="page-frame">
    <section id="testimonials" aria-labelledby="testimonials-title">
      <div className="section-inner">
        <div className="intro">
          <h2 id="testimonials-title">Loved by builders, trusted by teams</h2>
          <p>Join the thousands who made Cap their daily driver for showing work instead of writing about it.</p>
        </div>
        <div className="testimonials-grid">
          {testimonials.map(person => <a className="testimonial" href={person.href} target="_blank" rel="noopener noreferrer" key={person.handle}>
            <p className="quote">{person.quote}</p>
            <span className="author">
              <img src={person.img} width="36" height="36" alt="" />
              <span className="author-details"><span className="name">{person.name}</span><span className="handle">{person.handle}</span></span>
            </span>
          </a>)}
        </div>
        <div className="more"><a href="https://cap.so/testimonials">Read more testimonials</a></div>
      </div>
    </section>
  </main>;
}
