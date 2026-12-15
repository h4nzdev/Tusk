import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useScroll, useSpring, useTransform } from 'framer-motion'
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  Flame,
  FolderClosed,
  MessageSquare,
  Sparkles,
  Wand2,
} from 'lucide-react'
import mascot from '../assets/mascot.webp'
import { Brand } from '../components/Sidebar'
import { useRouter } from '../lib/router'
import { useApp } from '../state/store'
import '../styles/landing.css'

const CHAPTERS = [
  {
    id: 'workspace',
    num: '01',
    eyebrow: 'Calm command center',
    title: 'Every client project, one clear focus.',
    body: 'No sprawling boards or buried spreadsheets. Tusk opens to your active task, project progress, and a daily amber streak that keeps solo devs and small studios moving.',
    points: ['Navy-led light & dark themes', 'Daily streak & priority focus', 'Zero-clutter navigation'],
  },
  {
    id: 'ai-tasks',
    num: '02',
    eyebrow: 'Built for developers',
    title: 'Paste messy notes. Get a ready-to-ship task.',
    body: 'Copy a client message, Slack thread, or bug report straight into Tusk’s AI Task Assistant. It drafts the title, priority, due date, PR reference, and an interactive checklist automatically.',
    points: ['Instant title, priority & due date', 'Auto-detects PR # and issue refs', 'Clickable “Done when” checklists'],
  },
  {
    id: 'updates',
    num: '03',
    eyebrow: 'Client-ready updates',
    title: 'Turn dev work into calm progress stories.',
    body: 'Publish clean milestone updates with live delivery rings and scope stats. Clients see what shipped and what is next — without digging through your internal task backlog.',
    points: ['Published updates, newest first', 'Visual delivery ring & milestones', 'Read-only shareable preview link'],
  },
  {
    id: 'chat',
    num: '04',
    eyebrow: 'Zero confusion',
    title: 'Direct team chat, cleanly separated from AI.',
    body: 'Clients get three unmistakable tabs: Project Overview, Team Chat for talking directly with you, and an AI Assistant that answers questions strictly from shared updates.',
    points: ['Live Client ↔ Developer thread', 'Separate AI Q&A tab', 'Instant workspace notifications'],
  },
  {
    id: 'mascot',
    num: '05',
    eyebrow: 'Personal from minute one',
    title: 'Set up your workspace in a 20-second chat.',
    body: 'Skip the generic tooltip walls. Tusk greets new users conversationally to dial in theme, sidebar density, and notifications live — then lets you take a quick tour or jump straight in.',
    points: ['Live theme & layout switching', 'Optional 3-step workspace tour', 'Saved locally per account'],
  },
]

const PROBLEMS = [
  {
    stat: '23 min',
    label: 'Lost per interruption',
    title: '“Quick status check?” kills deep work',
    body: 'Research from UC Irvine shows it takes an average of 23 minutes to regain focus after a single interruption. Scattered Slack pings and status emails fracture a developer’s entire day.',
  },
  {
    stat: '5+ tools',
    label: 'Average delivery stack',
    title: 'Clients drown in internal dev tools',
    body: 'Forcing clients into Jira boards, GitHub PRs, and raw spreadsheets creates confusion instead of trust — so teams end up writing the same update three times.',
  },
  {
    stat: '37%',
    label: 'Of projects slip on clarity',
    title: 'Misaligned milestones stall sign-off',
    body: 'PMI’s Pulse of the Profession consistently finds poor communication and unclear scope among the top drivers of missed deadlines and rework.',
  },
]

const SOLUTIONS = [
  {
    title: 'One link replaces status meetings',
    body: 'Share a clean, read-only Client View showing real milestones, delivery progress, and published updates — without exposing messy internal tickets.',
  },
  {
    title: 'Paste once, ship faster',
    body: 'Drop raw client notes or bug reports into the AI Task Assistant and get a structured task with priority, due date, PR reference, and checklist.',
  },
  {
    title: 'Human chat & AI never collide',
    body: 'Clients get a dedicated Team Chat for talking to you and a separate AI Assistant tab for instant Q&A grounded strictly in shared updates.',
  },
]

const PRICING_PERKS = [
  'Unlimited client projects, tasks & milestones',
  'Developer AI Task Assistant & checklist workflows',
  'Dedicated Client View with Team Chat & AI Q&A',
  'Light & dark navy themes + conversational setup',
  'All future v1 updates included — zero monthly fees',
]

function StageVisual({ activeId }) {
  if (activeId === 'workspace') {
    return (
      <div className="land-mock">
        <div className="land-mock__hero">
          <span className="land-mock__eyebrow">CURRENT TASK · IN PROGRESS</span>
          <h3>Ship checkout promo guard</h3>
          <p>Prevent double discount when users click apply rapidly on mobile.</p>
          <div className="land-mock__pills">
            <span>High priority</span>
            <span>PR #214</span>
            <span>Due tomorrow</span>
          </div>
        </div>
        <div className="land-mock__streak">
          <div className="land-mock__streak-left">
            <span className="land-mock__flame"><Flame size={16} /></span>
            <div>
              <b>5 days streak</b>
              <span>Consistent shipping this week</span>
            </div>
          </div>
          <div className="land-mock__days">
            {['M', 'T', 'W', 'Th', 'F', 'S', 'Su'].map((d, i) => (
              <span key={d} className={`land-mock__day ${i < 5 ? 'is-on' : ''}`}>
                <i>{i < 5 ? <Flame size={11} /> : null}</i>
                <b>{d}</b>
              </span>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (activeId === 'ai-tasks') {
    return (
      <div className="land-mock">
        <div className="land-mock__ai-in">
          <span className="land-mock__ai-tag"><Sparkles size={12} /> Pasted by developer</span>
          <p>“URGENT: Fix checkout promo code applying twice. Check PR #214 before tomorrow.”</p>
        </div>
        <div className="land-mock__arrow"><Wand2 size={15} /> Drafted automatically</div>
        <div className="land-mock__card">
          <div className="land-mock__card-head">
            <b>Fix checkout promo code applying twice</b>
            <span className="land-mock__badge land-mock__badge--red">Urgent</span>
          </div>
          <div className="land-mock__meta-row">
            <span>PR #214</span>
            <span>·</span>
            <span>Due tomorrow</span>
          </div>
          <div className="land-mock__checks">
            <span><CheckSquare size={14} /> Add debounce &amp; server idempotency check</span>
            <span><CheckSquare size={14} /> Verify light &amp; dark checkout states</span>
          </div>
        </div>
      </div>
    )
  }

  if (activeId === 'updates') {
    return (
      <div className="land-mock">
        <div className="land-mock__client-top">
          <div>
            <span className="land-mock__eyebrow-dark">ACME STUDIO · CLIENT VIEW</span>
            <h3>Meridian Web Rebuild</h3>
            <p>78% delivered · Target Dec 24</p>
          </div>
          <div className="land-mock__ring">
            <span>78%</span>
          </div>
        </div>
        <div className="land-mock__card">
          <div className="land-mock__milestones">
            <span className="is-done"><CheckCircle2 size={14} /> Discovery &amp; planning <em>Complete</em></span>
            <span className="is-done"><CheckCircle2 size={14} /> Core build &amp; API <em>Complete</em></span>
            <span><FolderClosed size={14} /> Final polish &amp; launch <em>In progress</em></span>
          </div>
        </div>
      </div>
    )
  }

  if (activeId === 'chat') {
    return (
      <div className="land-mock">
        <div className="land-mock__tabs">
          <span>Project overview</span>
          <span className="is-on"><MessageSquare size={12} /> Team chat</span>
          <span><Sparkles size={12} /> AI Assistant</span>
        </div>
        <div className="land-mock__chat">
          <div className="land-mock__bubble is-theirs">
            <b>Acme Client</b>
            <p>Looks great! Can we ship the CSV export before Friday?</p>
          </div>
          <div className="land-mock__bubble is-mine">
            <b>You · Developer</b>
            <p>Already in progress — added it to this week’s milestone and will share a preview tomorrow.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="land-mock land-mock--mascot">
      <div className="land-mock__mascot-head">
        <img src={mascot} alt="Tusk mascot" draggable="false" />
        <div>
          <b>Tusk</b>
          <span>Workspace setup</span>
        </div>
      </div>
      <div className="land-mock__chat">
        <div className="land-mock__bubble is-theirs">
          <p>Hey! Before we jump in, which theme feels best to you?</p>
        </div>
        <div className="land-mock__bubble is-mine">
          <p>Dark theme</p>
        </div>
        <div className="land-mock__bubble is-theirs">
          <p>Sleek and easy on the eyes — applied! Want a quick tour, or skip it?</p>
        </div>
      </div>
    </div>
  )
}

const SLIDE_VARIANTS = {
  enter: (dir) => ({ opacity: 0, x: dir * 56 }),
  center: { opacity: 1, x: 0 },
  exit: (dir) => ({ opacity: 0, x: dir * -56 }),
}

const VISION_WORDS = [
  { text: 'Software' },
  { text: 'delivery' },
  { text: 'should' },
  { text: 'feel' },
  { text: 'calm,', accent: true },
  { text: 'honest,', accent: true },
  { text: 'and' },
  { text: 'effortless.', accent: true },
]

export function Landing() {
  const { navigate } = useRouter()
  const { isAuthenticated, session, profile, allPurchases, purchasePlan, toast } = useApp()
  const [active, setActive] = useState({ index: 0, dir: 1 })
  const activeIndex = active.index
  const stepRefs = useRef([])
  const { scrollY, scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 })
  const floatUp = useTransform(scrollY, [0, 520], [0, -42])
  const floatDown = useTransform(scrollY, [0, 520], [0, 32])

  const selectChapter = (nextIndex) => {
    setActive((prev) => (prev.index === nextIndex ? prev : { index: nextIndex, dir: nextIndex > prev.index ? 1 : -1 }))
  }

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const nodes = stepRefs.current
      const anchor = window.innerHeight * 0.45
      let bestIdx = 0
      let bestDist = Infinity
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i]
        if (!el) continue
        const r = el.getBoundingClientRect()
        const mid = r.top + r.height / 2
        const dist = Math.abs(mid - anchor)
        if (dist < bestDist) {
          bestDist = dist
          bestIdx = i
        }
      }
      selectChapter(bestIdx)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  const goApp = () => navigate(isAuthenticated ? '/overview' : '/auth')
  const myEmail = String(session?.email || profile?.email || '').toLowerCase()
  const alreadyOwned = isAuthenticated && allPurchases.some((p) => String(p.email).toLowerCase() === myEmail && p.status === 'paid')
  const buyNow = () => {
    if (!isAuthenticated) { navigate('/auth'); return }
    let method = 'GCash'
    try {
      const raw = localStorage.getItem('tusk-paymongo-config')
      const cfg = raw ? JSON.parse(raw) : null
      if (cfg?.enabled) method = cfg.mode === 'live' ? 'PayMongo (live)' : 'PayMongo (test)'
    } catch { /* ignore */ }
    const result = purchasePlan({ method })
    if (result?.error) toast(result.error, 'error')
  }
  const scrollToStory = () => {
    document.getElementById('tusk-story')?.scrollIntoView({ behavior: 'smooth' })
  }

  const activeChapter = CHAPTERS[activeIndex] || CHAPTERS[0]

  return (
    <div className="land">
      <motion.div className="land-progress" style={{ scaleX }} aria-hidden="true" />

      <header className="land-nav">
        <button type="button" className="land-nav__brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <Brand />
        </button>
        <nav className="land-nav__links" aria-label="Landing sections">
          <button type="button" onClick={() => document.getElementById('tusk-problem')?.scrollIntoView({ behavior: 'smooth' })}>Problem</button>
          <button type="button" onClick={scrollToStory}>How it works</button>
          <button type="button" onClick={() => document.getElementById('tusk-vision')?.scrollIntoView({ behavior: 'smooth' })}>Vision</button>
          <button type="button" onClick={() => document.getElementById('tusk-pricing')?.scrollIntoView({ behavior: 'smooth' })}>Pricing</button>
        </nav>
        <div className="land-nav__actions">
          {isAuthenticated ? (
            <button type="button" className="btn btn--primary" onClick={() => navigate('/overview')}>
              Open workspace <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : (
            <>
              <button type="button" className="btn btn--ghost" onClick={() => navigate('/auth')}>Sign in</button>
              <button type="button" className="btn btn--primary" onClick={() => navigate('/auth')}>
                Get started <ArrowRight size={15} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </header>

      <section className="land-hero">
        <div className="land-hero__bg" aria-hidden="true">
          <div className="land-hero__grid" />
          <div className="land-hero__glow land-hero__glow--a" />
          <div className="land-hero__glow land-hero__glow--b" />

          <motion.div className="land-float land-float--tl" style={{ y: floatUp }}>
            <span className="land-float__status"><i /> In progress</span>
            <b>Ship checkout guard</b>
            <span className="land-float__meta">PR #214 · High priority</span>
          </motion.div>

          <motion.div className="land-float land-float--bl" style={{ y: floatDown }}>
            <div className="land-float__streak">
              <span className="land-float__flame"><Flame size={14} /></span>
              <div>
                <b>5 days streak</b>
                <span className="land-float__dots"><i /><i /><i /><i /><i /><i className="is-off" /></span>
              </div>
            </div>
          </motion.div>

          <motion.div className="land-float land-float--tr" style={{ y: floatUp }}>
            <div className="land-float__ring-row">
              <span className="land-float__ring">78%</span>
              <div>
                <b>Meridian Web</b>
                <span className="land-float__meta">3/4 milestones done</span>
              </div>
            </div>
          </motion.div>

          <motion.div className="land-float land-float--br" style={{ y: floatDown }}>
            <span className="land-float__ai"><Sparkles size={12} /> AI Task Assistant</span>
            <b>Drafted from client note</b>
            <span className="land-float__meta">Urgent · Due tomorrow</span>
          </motion.div>
        </div>

        <motion.div
          className="land-hero__inner"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="land-hero__pill">
            <img src={mascot} alt="" aria-hidden="true" />
            Built for developers &amp; client clarity
          </span>
          <h1 className="land-hero__title">
            Build in the open.<br />
            <span>Keep every client in the loop.</span>
          </h1>
          <p className="land-hero__desc">
            Tusk brings your projects, AI-drafted tasks, published client updates, and direct team chat into one calm navy workspace.
          </p>
          <div className="land-hero__cta">
            <button type="button" className="btn btn--primary land-hero__btn" onClick={goApp}>
              {isAuthenticated ? 'Go to workspace' : 'Start your workspace'}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn--secondary land-hero__btn" onClick={scrollToStory}>
              Scroll the story <ArrowDown size={15} aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      </section>

      <section id="tusk-problem" className="land-band" aria-label="The problem and why Tusk matters">
        <div className="land-band__head">
          <span className="land-step__eyebrow">The problem · Research</span>
          <h2 className="land-band__title">Why client delivery breaks down</h2>
          <p className="land-band__desc">
            Developers lose hours every week translating code progress into client reassurance across disconnected tools.
          </p>
        </div>
        <div className="land-cards land-cards--3">
          {PROBLEMS.map((item, i) => (
            <motion.article
              key={item.title}
              className="land-info-card"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.38, delay: i * 0.06 }}
            >
              <div className="land-info-card__stat">
                <b>{item.stat}</b>
                <span>{item.label}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section className="land-band land-band--tight" aria-label="How Tusk solves it">
        <div className="land-band__head">
          <span className="land-step__eyebrow">The solution</span>
          <h2 className="land-band__title">Clarity for clients. Flow for developers.</h2>
          <p className="land-band__desc">
            Tusk turns the work you already do into a calm, transparent client experience automatically.
          </p>
        </div>
        <div className="land-cards land-cards--3">
          {SOLUTIONS.map((item, i) => (
            <motion.article
              key={item.title}
              className="land-sol-card"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.38, delay: i * 0.06 }}
            >
              <span className="land-sol-card__num">0{i + 1}</span>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section id="tusk-story" className="land-story" aria-label="How Tusk works">
        <div className="land-story__steps">
          {CHAPTERS.map((chapter, index) => {
            const isActive = index === activeIndex
            return (
              <article
                key={chapter.id}
                ref={(el) => { stepRefs.current[index] = el }}
                data-step-index={index}
                className={`land-step ${isActive ? 'is-active' : ''}`}
                onClick={() => selectChapter(index)}
              >
                <div className="land-step__meta">
                  <span className="land-step__num">{chapter.num}</span>
                  <span className="land-step__eyebrow">{chapter.eyebrow}</span>
                </div>
                <h2 className="land-step__title">{chapter.title}</h2>
                <p className="land-step__body">{chapter.body}</p>
                <ul className="land-step__points">
                  {chapter.points.map((pt) => (
                    <li key={pt}>
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
                <div className="land-step__mobile-stage">
                  <StageVisual activeId={chapter.id} />
                </div>
              </article>
            )
          })}
        </div>

        <div className="land-story__stage-wrap">
          <div className="land-stage">
            <div className="land-stage__bar">
              <span className="land-stage__dots" aria-hidden="true"><i /><i /><i /></span>
              <span className="land-stage__label">
                {activeChapter.num} / 05 · {activeChapter.eyebrow}
              </span>
              <div className="land-stage__pips" role="tablist" aria-label="Story chapters">
                {CHAPTERS.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={i === activeIndex}
                    aria-label={`Jump to ${c.eyebrow}`}
                    className={i === activeIndex ? 'is-on' : ''}
                    onClick={() => stepRefs.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                  />
                ))}
              </div>
            </div>
            <div className="land-stage__body">
              <AnimatePresence mode="wait" initial={false} custom={active.dir}>
                <motion.div
                  key={activeChapter.id}
                  custom={active.dir}
                  variants={SLIDE_VARIANTS}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <StageVisual activeId={activeChapter.id} />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      <section id="tusk-vision" className="land-band" aria-label="Our vision">
        <motion.div
          className="land-vision"
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45 }}
        >
          <span className="land-step__eyebrow">Our vision</span>
          <h2 className="land-vision__words" aria-label="Software delivery should feel calm, honest, and effortless.">
            {VISION_WORDS.map((word, idx) => (
              <span key={word.text} className="land-vision__word-clip" aria-hidden="true">
                <motion.span
                  className={word.accent ? 'land-vision__word is-accent' : 'land-vision__word'}
                  initial={{ opacity: 0, y: 26, filter: 'blur(6px)' }}
                  whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.48, delay: 0.08 + idx * 0.065, ease: [0.22, 1, 0.36, 1] }}
                >
                  {word.text}
                </motion.span>
              </span>
            ))}
          </h2>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            We believe independent developers and small product studios shouldn’t have to choose between shipping great code and keeping clients informed. Tusk is built to be the quiet layer between your repository and your client’s peace of mind — where progress speaks for itself.
          </motion.p>
        </motion.div>
      </section>

      <section id="tusk-pricing" className="land-band" aria-label="Pricing">
        <div className="land-band__head">
          <span className="land-step__eyebrow">Simple pricing</span>
          <h2 className="land-band__title">Pay once. Own your workflow.</h2>
          <p className="land-band__desc">
            No per-seat tax, no surprise renewals. One straightforward payment for everything in Tusk.
          </p>
        </div>
        <div className="land-price-stage">
          <div className="land-price-aura" aria-hidden="true">
            <span className="land-price-aura__beam land-price-aura__beam--a" />
            <span className="land-price-aura__beam land-price-aura__beam--b" />
          </div>
          <motion.div
            className="land-price"
            initial={{ opacity: 0, y: 42, scale: 0.96 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="land-price__top">
              <div>
                <span className="land-price__tag">Lifetime access</span>
                <h3>Tusk Complete</h3>
                <p>Built for solo developers, freelancers, and lean studios.</p>
              </div>
              <div className="land-price__amount">
                <strong>₱99</strong>
                <span>one-time payment</span>
              </div>
            </div>
            <ul className="land-price__perks">
              {PRICING_PERKS.map((perk, idx) => (
                <motion.li
                  key={perk}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: 0.14 + idx * 0.06 }}
                >
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>{perk}</span>
                </motion.li>
              ))}
            </ul>
            <div className="land-price__foot">
              <button type="button" className="btn btn--primary land-hero__btn" onClick={alreadyOwned ? goApp : buyNow}>
                {!isAuthenticated ? 'Get Tusk for ₱99' : alreadyOwned ? 'You own Tusk Complete · Open workspace' : 'Buy Tusk Complete · ₱99'}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
              <span className="land-price__note">Instant access · Demo workspace available free</span>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="land-cta">
        <div className="land-cta__card">
          <img src={mascot} alt="Tusk mascot" className="land-cta__mascot" draggable="false" />
          <h2>Ready to calm your client workflow?</h2>
          <p>Sign in with Google or email and spin up your first project in under a minute.</p>
          <button type="button" className="land-cta__btn" onClick={goApp}>
            {isAuthenticated ? 'Back to workspace' : 'Launch Tusk'}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </section>

      <footer className="land-footer">
        <Brand />
        <span>Tusk · Developer-first project clarity &amp; client updates</span>
        <button type="button" className="land-footer__admin" onClick={() => navigate('/admin')}>Admin</button>
      </footer>
    </div>
  )
}
