export interface PodcastChapter {
  timeSec: number;
  label: string;
}

export interface PodcastComment {
  id: string;
  episodeId: string;
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  text: string;
  createdAt: string;
}

export interface PodcastPlaylist {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  episodeIds: string[];
  createdAt: string;
}

export interface PodcastEpisode {
  id: string;
  episodeNumber: number;
  showName: string;
  title: string;
  host: string;
  guest: string;
  topic: '#Podcasts' | '#TechTalks' | '#LiveMusic' | '#Gaming';
  publishedAt: string;
  durationSeconds: number;
  plays: number;
  likes: number;
  likedBy: string[];
  comments: PodcastComment[];
  coverUrl: string;
  summary: string;
  chapters: PodcastChapter[];
  transcriptExcerpt: string;
  audioUrl?: string;
}

type SeedPodcastEpisode = Omit<PodcastEpisode, 'likes' | 'likedBy' | 'comments'>;

const SEED_EPISODES: SeedPodcastEpisode[] = [
  {
    id: 'pod-001',
    episodeNumber: 48,
    showName: 'Signal & Stage',
    title: 'Sub-Second Live Rooms: Architecting WebRTC Peer Mesh at Scale',
    host: 'Elena Vance',
    guest: 'Marcus Chen',
    topic: '#TechTalks',
    publishedAt: '2026-11-29',
    durationSeconds: 2640,
    plays: 1842,
    coverUrl: '/images/podcast_tech_studio_1796120450709.jpg',
    summary: 'Deep dive into ICE candidate negotiation, adaptive bitrate video channels, and keeping live guest co-hosting resilient across mobile networks.',
    chapters: [
      { timeSec: 0, label: 'Introduction & ICE Cold Starts' },
      { timeSec: 480, label: 'Peer Mesh vs SFU Tradeoffs' },
      { timeSec: 1320, label: 'Audio Channel Priority Under Loss' },
      { timeSec: 2100, label: 'Listener Q&A' }
    ],
    transcriptExcerpt: 'Elena: When a viewer switches from stage to co-host audio, your signaling handshake has less than 400 milliseconds before it feels sluggish. Marcus: Exactly—pre-warming STUN candidates makes that join nearly instant.'
  },
  {
    id: 'pod-002',
    episodeNumber: 47,
    showName: 'Analog Sessions',
    title: 'Tape Saturation, Ribbon Mics, and Live Room Acoustics',
    host: 'Devon Brooks',
    guest: 'Sora Takahashi',
    topic: '#LiveMusic',
    publishedAt: '2026-11-26',
    durationSeconds: 2190,
    plays: 1490,
    coverUrl: '/images/podcast_music_vinyl_1796120449076.jpg',
    summary: 'How touring engineers capture warm vinyl-grade live sets inside compact rooms using ribbon figure-8 placement and clean gain staging.',
    chapters: [
      { timeSec: 0, label: 'Warming Up the Studio Desk' },
      { timeSec: 540, label: 'Figure-8 Nulls for Bleed Control' },
      { timeSec: 1410, label: 'Vinyl Mastering Dynamics' }
    ],
    transcriptExcerpt: 'Devon: Everyone chases plugins, yet moving a ribbon mic four inches off-axis fixes half the harshness in a live broadcast room.'
  },
  {
    id: 'pod-003',
    episodeNumber: 112,
    showName: 'Creator Ledger',
    title: 'Turning Weekly Audio Channels into Sustainable Listener Clubs',
    host: 'Nadia Patel',
    guest: 'Liam O’Connor',
    topic: '#Podcasts',
    publishedAt: '2026-11-24',
    durationSeconds: 1980,
    plays: 2315,
    coverUrl: '/images/podcast_founders_desk_1796120451161.jpg',
    summary: 'Practical format breakdown for independent podcasters mixing live audience call-ins with tight 30-minute edited replays.',
    chapters: [
      { timeSec: 0, label: 'Why Live Call-Ins Boost Retention' },
      { timeSec: 620, label: 'Structuring Two-Channel Shows' },
      { timeSec: 1480, label: 'Episode Cadence & Listener Loops' }
    ],
    transcriptExcerpt: 'Nadia: Keeping Video and Audio channels clearly separated lets mobile commuters listen seamlessly while desktop viewers stay engaged in chat.'
  },
  {
    id: 'pod-004',
    episodeNumber: 31,
    showName: 'Frame Zero',
    title: '120Hz Netcode, Spatial Voice, and Tournament Casting Workflows',
    host: 'Kai Mercer',
    guest: 'Tessa Lindqvist',
    topic: '#Gaming',
    publishedAt: '2026-11-21',
    durationSeconds: 2430,
    plays: 1674,
    coverUrl: '/images/podcast_tech_studio_1796120450709.jpg',
    summary: 'Behind the scenes of competitive esports broadcasts—syncing low-latency observer feeds with live caster commentary and audience polls.',
    chapters: [
      { timeSec: 0, label: 'Observer Camera Choreography' },
      { timeSec: 780, label: 'Caster Ducking & Gain Rules' },
      { timeSec: 1650, label: 'Real-Time Match Polls' }
    ],
    transcriptExcerpt: 'Kai: Viewers tolerate 720p video much better than an audio drop during a clutch round—Audio Channel clarity always wins.'
  },
  {
    id: 'pod-005',
    episodeNumber: 46,
    showName: 'Signal & Stage',
    title: 'Zero-Friction Browser Studios: WebAudio Mixing Without Hardware',
    host: 'Elena Vance',
    guest: 'Rohan Nair',
    topic: '#TechTalks',
    publishedAt: '2026-11-18',
    durationSeconds: 2050,
    plays: 1128,
    coverUrl: '/images/podcast_tech_studio_1796120450709.jpg',
    summary: 'Building reliable browser-native compressors, canvas stream fallbacks, and real-time VU metering inside modern single-page broadcast tools.',
    chapters: [
      { timeSec: 0, label: 'WebAudio Graph Basics' },
      { timeSec: 690, label: 'Canvas Capture Streams for Standby' },
      { timeSec: 1500, label: 'Browser Permission Recovery' }
    ],
    transcriptExcerpt: 'Rohan: Whenever camera permissions are denied or unavailable, switching smoothly to an animated studio canvas keeps the channel alive without crashing.'
  },
  {
    id: 'pod-006',
    episodeNumber: 45,
    showName: 'Analog Sessions',
    title: 'Late-Night Synth Improv & Modular Clock Sync on Air',
    host: 'Devon Brooks',
    guest: 'Mina Alvarez',
    topic: '#LiveMusic',
    publishedAt: '2026-11-15',
    durationSeconds: 2880,
    plays: 1955,
    coverUrl: '/images/podcast_music_vinyl_1796120449076.jpg',
    summary: 'Mina Alvarez breaks down live hardware synth improvisation, MIDI clock discipline, and taking real-time tempo prompts from stream chat.',
    chapters: [
      { timeSec: 0, label: 'Patching the Opening Drone' },
      { timeSec: 940, label: 'Syncing Drum Machines Live' },
      { timeSec: 2100, label: 'Chat-Driven Chord Changes' }
    ],
    transcriptExcerpt: 'Mina: Reading audience reactions in real time turns a solo studio jam into a shared concert experience.'
  },
  {
    id: 'pod-007',
    episodeNumber: 111,
    showName: 'Creator Ledger',
    title: 'Designing Calm Studio Interfaces That Keep Hosts Focused',
    host: 'Nadia Patel',
    guest: 'Julian Hart',
    topic: '#Podcasts',
    publishedAt: '2026-11-12',
    durationSeconds: 1740,
    plays: 1380,
    coverUrl: '/images/podcast_founders_desk_1796120451161.jpg',
    summary: 'Why collapsing inactive channels and stripping away noisy chrome helps creators stay present during live interviews.',
    chapters: [
      { timeSec: 0, label: 'Cognitive Load on Air' },
      { timeSec: 580, label: 'Minimized Standby Docks' },
      { timeSec: 1200, label: 'Actionable Cue Cards' }
    ],
    transcriptExcerpt: 'Julian: If a channel is idle, shrink it to a single scannable line. Only expand what is live or actively being monitored.'
  },
  {
    id: 'pod-008',
    episodeNumber: 30,
    showName: 'Frame Zero',
    title: 'Co-Op Speedrun Marathons & Multi-Room Chat Moderation',
    host: 'Kai Mercer',
    guest: 'Owen Gallagher',
    topic: '#Gaming',
    publishedAt: '2026-11-09',
    durationSeconds: 2310,
    plays: 1209,
    coverUrl: '/images/podcast_founders_desk_1796120451161.jpg',
    summary: 'Coordinating multi-runner charities across live channels with pinned milestones, rapid guest handoffs, and moderated community chat.',
    chapters: [
      { timeSec: 0, label: 'Relay Handoff Checklist' },
      { timeSec: 840, label: 'Pinning Live Milestones' },
      { timeSec: 1620, label: 'Keeping Chat Welcoming' }
    ],
    transcriptExcerpt: 'Owen: Having clear guest handoffs means the next host is checked in before the current session wraps.'
  },
  {
    id: 'pod-009',
    episodeNumber: 110,
    showName: 'Creator Ledger',
    title: 'Show Notes, Chapter Markers, and High-Retention Podcast Datasets',
    host: 'Nadia Patel',
    guest: 'Claire Beaumont',
    topic: '#Podcasts',
    publishedAt: '2026-11-05',
    durationSeconds: 1860,
    plays: 1620,
    coverUrl: '/images/podcast_founders_desk_1796120451161.jpg',
    summary: 'Structuring episode metadata, searchable transcripts, and timestamped chapters so listeners discover back-catalog episodes effortlessly.',
    chapters: [
      { timeSec: 0, label: 'Metadata Hygiene for Audio' },
      { timeSec: 600, label: 'Designing Searchable Transcripts' },
      { timeSec: 1290, label: 'Measuring Replay Drop-Off' }
    ],
    transcriptExcerpt: 'Claire: A clean podcast dataset with chapters and topic tags doubles back-catalog discovery inside any community hub.'
  },
  {
    id: 'pod-010',
    episodeNumber: 45,
    showName: 'Signal & Stage',
    title: 'Deploying Socket Signaling & Serverless APIs Side by Side',
    host: 'Elena Vance',
    guest: 'Tariq Mansoor',
    topic: '#TechTalks',
    publishedAt: '2026-11-02',
    durationSeconds: 2100,
    plays: 1410,
    coverUrl: '/images/podcast_tech_studio_1796120450709.jpg',
    summary: 'Architectural playbook for splitting stateless REST APIs from stateful long-lived WebSocket rooms cleanly across cloud hosts.',
    chapters: [
      { timeSec: 0, label: 'Stateless vs Stateful Splits' },
      { timeSec: 720, label: 'Runtime Config Injection' },
      { timeSec: 1440, label: 'Health Checks & Graceful Shutdowns' }
    ],
    transcriptExcerpt: 'Tariq: Exposing a tiny runtime-config endpoint lets static edge deployments connect directly to your persistent signaling host.'
  },
  {
    id: 'pod-011',
    episodeNumber: 44,
    showName: 'Analog Sessions',
    title: 'Acoustic Guitar Mic Pairs & Stereo Image Width for Streams',
    host: 'Devon Brooks',
    guest: 'Hannah Kim',
    topic: '#LiveMusic',
    publishedAt: '2026-10-29',
    durationSeconds: 1920,
    plays: 980,
    coverUrl: '/images/podcast_music_vinyl_1796120449076.jpg',
    summary: 'Comparing XY coincident pairs versus spaced condenser setups when mixing intimate acoustic sessions down for stereo headphones.',
    chapters: [
      { timeSec: 0, label: 'XY vs Spaced Pair Test' },
      { timeSec: 660, label: 'Mono Compatibility Check' },
      { timeSec: 1350, label: 'Room Tone Balancing' }
    ],
    transcriptExcerpt: 'Hannah: Check your mix in mono every ten minutes—listeners on phones will thank you.'
  },
  {
    id: 'pod-012',
    episodeNumber: 109,
    showName: 'Creator Ledger',
    title: 'Open Mic Formats: Bringing Viewers On-Air Safely with Guest Mode',
    host: 'Nadia Patel',
    guest: 'Victor Solis',
    topic: '#Podcasts',
    publishedAt: '2026-10-25',
    durationSeconds: 2040,
    plays: 1755,
    coverUrl: '/images/podcast_founders_desk_1796120451161.jpg',
    summary: 'Best practices for inviting listeners onto the stage using audio-only or video guest slots while protecting room quality.',
    chapters: [
      { timeSec: 0, label: 'Audio-Only vs Video Guests' },
      { timeSec: 700, label: 'Pre-Screening in Live Chat' },
      { timeSec: 1450, label: 'Moderator Controls & Safety' }
    ],
    transcriptExcerpt: 'Victor: Offering an Audio Only join button brings shy listeners into the conversation who would never turn on a webcam.'
  }
];

export const INITIAL_PODCAST_DATASET: PodcastEpisode[] = SEED_EPISODES.map((ep, idx) => ({
  ...ep,
  likes: 24 + ((12 - idx) * 7),
  likedBy: [],
  comments: [],
}));
