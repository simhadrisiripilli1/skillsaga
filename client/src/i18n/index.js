import { useAuth } from '../context/AuthContext.jsx';

const STRINGS = {
  en: {
    appName: 'SkillSaga',
    tagline: 'Any skill. Your world. Your language.',
    navDashboard: 'Dashboard',
    navNewSkill: 'New skill',
    navSettings: 'Settings',
    navLogin: 'Log in',
    navRegister: 'Get started',
    navLogout: 'Log out',
    serverConnected: 'Server connected',
    serverChecking: 'Checking server connection…',
    serverOffline: 'Could not reach the server. Make sure the backend is running.',
    feature1Title: 'Your story world',
    feature1Body: 'Learn in a playful cartoon world, a dramatic web series, or clean study mode.',
    feature2Title: 'Original tutor cast',
    feature2Body: 'Every lesson is guided by an original character tutor with safety rules built in.',
    feature3Title: 'Adaptive re-planning',
    feature3Body: 'Honest scoring tracks mastery and reshapes your plan whenever a topic feels tough.',
    loginTitle: 'Welcome back',
    registerTitle: 'Create your account',
    nameLabel: 'Full name',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    passwordHint: 'At least 8 characters, with one letter and one number.',
    dashboardTitle: 'Your learning journeys',
    startNewSkill: 'Start a new skill',
    emptyCourses: 'You have not started a skill yet. Tell us what you want to learn!',
    continueBtn: 'Open map',
    progressBtn: 'Progress',
    onboardingTitle: 'Design your learning adventure',
    pickGenre: 'Pick your world',
    pickLanguage: 'Pick your language',
    whatToLearn: 'What do you want to learn?',
    whatToLearnPlaceholder: 'e.g. I want to learn Python loops in 1 week, 1 hour a day. I am a beginner.',
    tryExample: 'Try an example',
    analyzeBtn: 'Analyze my goal',
    skipQuestions: 'Skip and build plan',
    buildPlanBtn: 'Build my plan',
    approvePlanBtn: 'Approve plan',
    explanation: 'Explanation',
    storyExample: 'Story example',
    demonstration: 'Step-by-step demonstration',
    tryIt: 'Try it yourself',
    recap: 'Recap',
    safetyTitle: 'Safety notes',
    changeStyleTitle: 'Change the style',
    justThisTopic: 'Just this topic',
    fromNowOn: 'From now on',
    applyStyle: 'Regenerate lesson',
    practiceBtn: 'Practice this topic',
    submitBtn: 'Submit answers',
    updatePlanBtn: 'Update my plan',
    retryBtn: 'Retry',
    backToMap: 'Back to map',
    weakTopicsTitle: 'Topics to revisit',
    practiceAgain: 'Practise again',
    onTrack: 'On track',
    notOnTrack: 'Needs attention',
    daysLeft: 'Days left',
    completion: 'Completion',
    settingsTitle: 'Preferences',
    savePreferences: 'Save preferences',
    savedMessage: 'Preferences saved.',
    status_not_started: 'Not started',
    status_learning: 'Learning',
    status_mastered: 'Mastered',
    status_weak: 'Weak',
    status_draft: 'Draft',
    status_active: 'Active',
    status_completed: 'Completed',
  },
  // TODO: Have a native Telugu speaker review all Telugu UI strings below.
  te: {
    appName: 'SkillSaga',
    tagline: 'ఏ నైపుణ్యమైనా. మీ ప్రపంచం. మీ భాష.', // TODO: verify Telugu phrasing
    navDashboard: 'డ్యాష్‌బోర్డ్', // TODO: verify Telugu phrasing
    navNewSkill: 'కొత్త నైపుణ్యం', // TODO: verify Telugu phrasing
    navSettings: 'సెట్టింగ్స్', // TODO: verify Telugu phrasing
    navLogin: 'లాగిన్', // TODO: verify Telugu phrasing
    navRegister: 'ప్రారంభించండి', // TODO: verify Telugu phrasing
    navLogout: 'లాగ్ అవుట్', // TODO: verify Telugu phrasing
    serverConnected: 'సర్వర్ కనెక్ట్ అయింది', // TODO: verify Telugu phrasing
    serverChecking: 'సర్వర్ కనెక్షన్ తనిఖీ చేస్తోంది…', // TODO: verify Telugu phrasing
    serverOffline: 'సర్వర్‌ను చేరుకోలేకపోయాము. బ్యాకెండ్ రన్ అవుతోందో చూడండి.', // TODO: verify Telugu phrasing
    feature1Title: 'మీ కథా ప్రపంచం', // TODO: verify Telugu phrasing
    feature1Body: 'కార్టూన్ ప్రపంచం, వెబ్ సిరీస్ లేదా సరళమైన స్టడీ మోడ్‌లో నేర్చుకోండి.', // TODO: verify Telugu phrasing
    feature2Title: 'సొంత ట్యూటర్ పాత్రలు', // TODO: verify Telugu phrasing
    feature2Body: 'ప్రతి పాఠాన్ని భద్రతా నియమాలతో కూడిన ప్రత్యేకమైన పాత్ర నేర్పుతుంది.', // TODO: verify Telugu phrasing
    feature3Title: 'అనుకూల రీ-ప్లానింగ్', // TODO: verify Telugu phrasing
    feature3Body: 'కష్టంగా అనిపించిన అంశాలకు మీ ప్లాన్‌ను స్వయంగా సర్దుబాటు చేస్తుంది.', // TODO: verify Telugu phrasing
    loginTitle: 'తిరిగి స్వాగతం', // TODO: verify Telugu phrasing
    registerTitle: 'మీ ఖాతాను సృష్టించండి', // TODO: verify Telugu phrasing
    nameLabel: 'పూర్తి పేరు', // TODO: verify Telugu phrasing
    emailLabel: 'ఇమెయిల్', // TODO: verify Telugu phrasing
    passwordLabel: 'పాస్‌వర్డ్', // TODO: verify Telugu phrasing
    passwordHint: 'కనీసం 8 అక్షరాలు, ఒక అక్షరం మరియు ఒక సంఖ్య ఉండాలి.', // TODO: verify Telugu phrasing
    dashboardTitle: 'మీ అభ్యాస ప్రయాణాలు', // TODO: verify Telugu phrasing
    startNewSkill: 'కొత్త నైపుణ్యం ప్రారంభించండి', // TODO: verify Telugu phrasing
    emptyCourses: 'ఇంకా ఏ నైపుణ్యం ప్రారంభించలేదు. మీరు ఏమి నేర్చుకోవాలనుకుంటున్నారో చెప్పండి!', // TODO: verify Telugu phrasing
    continueBtn: 'మ్యాప్ తెరవండి', // TODO: verify Telugu phrasing
    progressBtn: 'పురోగతి', // TODO: verify Telugu phrasing
    onboardingTitle: 'మీ అభ్యాస ప్రణాళికను రూపొందించండి', // TODO: verify Telugu phrasing
    pickGenre: 'మీ ప్రపంచాన్ని ఎంచుకోండి', // TODO: verify Telugu phrasing
    pickLanguage: 'మీ భాషను ఎంచుకోండి', // TODO: verify Telugu phrasing
    whatToLearn: 'మీరు ఏమి నేర్చుకోవాలనుకుంటున్నారు?', // TODO: verify Telugu phrasing
    whatToLearnPlaceholder: 'ఉదా: 1 వారంలో Python loops నేర్చుకోవాలి, రోజుకు 1 గంట. నేను beginner.', // TODO: verify Telugu phrasing
    tryExample: 'ఉదాహరణ ప్రయత్నించండి', // TODO: verify Telugu phrasing
    analyzeBtn: 'నా లక్ష్యాన్ని విశ్లేషించండి', // TODO: verify Telugu phrasing
    skipQuestions: 'దాటవేసి ప్లాన్ రూపొందించండి', // TODO: verify Telugu phrasing
    buildPlanBtn: 'ప్లాన్ రూపొందించండి', // TODO: verify Telugu phrasing
    approvePlanBtn: 'ప్లాన్ ఆమోదించండి', // TODO: verify Telugu phrasing
    explanation: 'వివరణ', // TODO: verify Telugu phrasing
    storyExample: 'కథ ఉదాహరణ', // TODO: verify Telugu phrasing
    demonstration: 'దశలవారీగా చూపడం', // TODO: verify Telugu phrasing
    tryIt: 'స్వయంగా ప్రయత్నించండి', // TODO: verify Telugu phrasing
    recap: 'పునరావృతం', // TODO: verify Telugu phrasing
    safetyTitle: 'భద్రతా సూచనలు', // TODO: verify Telugu phrasing
    changeStyleTitle: 'శైలిని మార్చండి', // TODO: verify Telugu phrasing
    justThisTopic: 'ఈ అంశానికి మాత్రమే', // TODO: verify Telugu phrasing
    fromNowOn: 'ఇకపై అన్నింటికీ', // TODO: verify Telugu phrasing
    applyStyle: 'పాఠాన్ని మళ్ళీ రూపొందించండి', // TODO: verify Telugu phrasing
    practiceBtn: 'ఈ అంశాన్ని ప్రాక్టీస్ చేయండి', // TODO: verify Telugu phrasing
    submitBtn: 'సమాధానాలు సమర్పించండి', // TODO: verify Telugu phrasing
    updatePlanBtn: 'నా ప్లాన్‌ను అప్‌డేట్ చేయండి', // TODO: verify Telugu phrasing
    retryBtn: 'మళ్ళీ ప్రయత్నించండి', // TODO: verify Telugu phrasing
    backToMap: 'మ్యాప్‌కు తిరిగి వెళ్ళండి', // TODO: verify Telugu phrasing
    weakTopicsTitle: 'మళ్ళీ చదవాల్సిన అంశాలు', // TODO: verify Telugu phrasing
    practiceAgain: 'మళ్ళీ ప్రాక్టీస్ చేయండి', // TODO: verify Telugu phrasing
    onTrack: 'సరైన మార్గంలో ఉంది', // TODO: verify Telugu phrasing
    notOnTrack: 'శ్రద్ధ అవసరం', // TODO: verify Telugu phrasing
    daysLeft: 'మిగిలిన రోజులు', // TODO: verify Telugu phrasing
    completion: 'పూర్తయిన శాతం', // TODO: verify Telugu phrasing
    settingsTitle: 'అభిరుచులు', // TODO: verify Telugu phrasing
    savePreferences: 'సెట్టింగ్స్ సేవ్ చేయండి', // TODO: verify Telugu phrasing
    savedMessage: 'సెట్టింగ్స్ సేవ్ చేయబడ్డాయి.', // TODO: verify Telugu phrasing
    status_not_started: 'ప్రారంభించలేదు', // TODO: verify Telugu phrasing
    status_learning: 'నేర్చుకుంటున్నారు', // TODO: verify Telugu phrasing
    status_mastered: 'ప్రావీణ్యం పొందారు', // TODO: verify Telugu phrasing
    status_weak: 'బలహీనం', // TODO: verify Telugu phrasing
    status_draft: 'డ్రాఫ్ట్', // TODO: verify Telugu phrasing
    status_active: 'యాక్టివ్', // TODO: verify Telugu phrasing
    status_completed: 'పూర్తయింది', // TODO: verify Telugu phrasing
  },
};

export function useT() {
  const { language } = useAuth();
  const dict = STRINGS[language] || STRINGS.en;
  return (key) => dict[key] ?? STRINGS.en[key] ?? key;
}

export const SUPPORTED_LANGUAGES = [
  { id: 'en', label: 'English', native: 'English' },
  { id: 'te', label: 'Telugu', native: 'తెలుగు' },
];
