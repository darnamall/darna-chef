import React, { useState } from 'react';
import { BookOpen, FileText, Info, ShieldCheck, ChevronRight, ArrowLeft, ExternalLink } from 'lucide-react';
import type { Language } from '../types';

type PageId = 'privacy' | 'terms' | 'about' | 'developer';

const copy = {
  fr: {
    heading: 'Informations & documents',
    subtitle: 'Transparence, confiance et informations officielles de DARNA CHEF.',
    titles: {
      privacy: 'Politique de confidentialité',
      terms: 'Conditions générales',
      about: 'À propos de DARNA CHEF',
      developer: 'À propos du développeur',
    },
    descriptions: {
      privacy: 'Données personnelles et utilisation des services.',
      terms: 'Règles d’utilisation de l’application.',
      about: 'Notre mission et les fonctionnalités de l’application.',
      developer: 'Éditeur, propriété et contact officiel.',
    },
    updated: 'Dernière mise à jour : 27 décembre 2026',
    back: 'Retour aux informations',
    website: 'Site officiel',
    privacy: [
      ['1. Responsable et portée', 'DARNA CHEF est une application de cuisine intelligente accessible sur https://chef.darnamall.tn/. Cette page explique les catégories de données utilisées par les fonctionnalités actuelles.'],
      ['2. Données que vous fournissez', 'Selon les fonctions utilisées, l’application peut traiter votre nom d’affichage, votre adresse e-mail fournie par Google lors de la connexion, votre langue, votre ville, la taille du foyer, vos préférences alimentaires, allergies, recettes enregistrées, listes de courses, plans de repas, ingrédients de votre garde-manger et contenus que vous publiez dans la communauté ou soumettez comme suggestion.'],
      ['3. Assistant IA et conversations', 'Lorsque vous utilisez l’assistant culinaire, les messages, le contexte de recette et les informations pertinentes que vous choisissez de partager — par exemple des ingrédients du garde-manger, préférences ou allergies — peuvent être transmis au service Google Gemini afin de générer une réponse. N’envoyez pas d’informations sensibles qui ne sont pas nécessaires à votre demande.'],
      ['4. Voix et microphone', 'Les fonctions vocales nécessitent l’accès au microphone lorsque vous les activez. Les données audio ou leur transcription peuvent être traitées par les services Google utilisés pour la reconnaissance vocale, la conversation en direct ou la synthèse vocale. L’accès au microphone peut être refusé dans les paramètres de votre appareil; certaines fonctions vocales ne seront alors pas disponibles.'],
      ['5. Stockage et fournisseurs', 'L’application utilise Firebase Authentication pour la connexion et Cloud Firestore pour synchroniser certaines données de compte, de profil, de garde-manger, de listes, de plans et de communauté. Google Gemini est utilisé pour les fonctions d’intelligence artificielle. Ces fournisseurs traitent les données nécessaires à la fourniture de leurs services selon leurs propres conditions et politiques.'],
      ['6. Localisation et services contextuels', 'Si vous choisissez d’utiliser la localisation, les coordonnées de votre appareil peuvent être utilisées pour obtenir des informations contextuelles telles que la météo. La ville sélectionnée dans votre profil peut également servir à afficher des informations locales et des horaires de prière. Vous pouvez refuser l’autorisation de localisation et choisir une ville manuellement.'],
      ['7. Conservation et sécurité', 'Les données synchronisées restent associées à votre compte jusqu’à leur suppression par les fonctions disponibles ou selon les mécanismes du fournisseur concerné. L’application applique des contrôles d’accès et des mesures techniques, mais aucun service en ligne ne peut garantir une sécurité absolue.'],
      ['8. Vos choix et vos droits', 'Vous pouvez modifier les informations de profil disponibles dans l’application, limiter l’accès au microphone ou à la localisation depuis votre appareil, et demander la suppression de vos données ou de votre compte en utilisant le contact du site officiel. Certaines données peuvent être conservées lorsque la loi l’exige ou pour traiter une demande en cours.'],
      ['9. Enfants', 'DARNA CHEF n’est pas conçu pour collecter sciemment des données personnelles d’enfants sans l’autorisation requise d’un parent ou représentant légal.'],
      ['10. Modifications et contact', 'Cette politique peut être mise à jour lorsque l’application ou ses fournisseurs évoluent. La date de mise à jour sera indiquée en haut de cette page. Pour toute question relative à la confidentialité, consultez le site officiel : https://chef.darnamall.tn/.'],
    ],
    terms: [
      ['1. Acceptation', 'En accédant à DARNA CHEF ou en l’utilisant, vous acceptez les présentes conditions. Si vous ne les acceptez pas, veuillez cesser d’utiliser l’application.'],
      ['2. Compte et informations', 'Vous êtes responsable de l’exactitude des informations que vous fournissez, de la sécurité de votre compte et de toute activité réalisée depuis celui-ci. N’usurpez pas l’identité d’une autre personne.'],
      ['3. Utilisation autorisée', 'Vous vous engagez à utiliser l’application conformément à la loi, à respecter les autres utilisateurs et à ne pas tenter de perturber, contourner ou compromettre les systèmes, comptes ou données de DARNA CHEF.'],
      ['4. Conseils générés par IA', 'Les réponses de l’assistant, recettes, quantités, substitutions et estimations nutritionnelles sont fournies à titre informatif. Elles peuvent contenir des erreurs ou être incomplètes. Vérifiez les ingrédients, les temps et températures de cuisson ainsi que les informations importantes avant de les appliquer.'],
      ['5. Allergies et sécurité alimentaire', 'Vous êtes responsable de vérifier les allergènes, les risques de contamination croisée, la fraîcheur et la conservation des aliments, ainsi que la cuisson adaptée. Ne vous fiez pas uniquement à une réponse générée par IA pour une décision liée à une allergie, une maladie ou une situation médicale. En cas de doute, demandez conseil à un professionnel qualifié.'],
      ['6. Contenus des utilisateurs', 'Vous restez responsable des recettes, commentaires, photos et suggestions que vous publiez. Vous devez disposer des droits nécessaires sur les contenus partagés et ne pas publier de contenu illicite, trompeur, dangereux ou portant atteinte aux droits d’autrui.'],
      ['7. Propriété intellectuelle', 'La marque DARNA CHEF, son identité visuelle, ses interfaces, ses textes et ses éléments logiciels sont protégés par les droits applicables. Toute reproduction ou exploitation non autorisée est interdite.'],
      ['8. Disponibilité et évolution', 'Les fonctionnalités peuvent être modifiées, suspendues ou améliorées. L’accès peut être temporairement interrompu pour maintenance, sécurité, panne réseau ou indisponibilité d’un fournisseur tiers.'],
      ['9. Limitation', 'Dans les limites permises par la loi, DARNA CHEF ne garantit pas que les réponses générées seront toujours exactes ou adaptées à chaque situation et ne remplace pas un chef professionnel, un nutritionniste ou un professionnel de santé. Les droits impératifs des consommateurs restent applicables.'],
      ['10. Modification des conditions', 'Les présentes conditions peuvent être mises à jour. La poursuite de l’utilisation après publication d’une nouvelle version vaut prise de connaissance de celle-ci, dans la mesure permise par la loi.'],
    ],
    about: [
      ['Une cuisine plus simple et plus intelligente', 'DARNA CHEF est une application culinaire qui associe recettes, organisation du quotidien et assistance intelligente pour accompagner les utilisateurs dans leur cuisine.'],
      ['Une identité tunisienne', 'Le projet met à l’honneur le patrimoine culinaire tunisien et ses spécialités régionales, tout en proposant également des inspirations et recettes d’autres cuisines.'],
      ['Votre assistant personnel', 'L’assistant culinaire peut répondre aux questions, guider la préparation et accompagner certaines actions vocales. Chaque utilisateur peut choisir le nom par lequel il souhaite appeler son assistant.'],
      ['Votre garde-manger', 'Les outils de garde-manger permettent d’organiser les ingrédients, de suivre les quantités et d’aider à trouver des idées selon les produits disponibles. Les fonctions disponibles peuvent évoluer avec les mises à jour.'],
      ['Version et site', 'Application : DARNA CHEF. Année : 2026. Site officiel : https://chef.darnamall.tn/.'],
    ],
    developer: [
      ['Éditeur', 'DARNA CHEF — projet indépendant de technologie culinaire.'],
      ['Développement', 'Conception et développement du produit DARNA CHEF. Les informations personnelles du développeur ne sont pas publiées sur cette page.'],
      ['Propriété', '© 2026 DARNA CHEF. Tous droits réservés, sous réserve des licences applicables aux composants et contenus tiers.'],
      ['Contact officiel', 'Pour toute question concernant l’application, son fonctionnement ou les données personnelles, utilisez le site officiel : https://chef.darnamall.tn/.'],
    ],
    footer: 'Ces informations décrivent les fonctions actuellement identifiées dans l’application. Elles doivent être révisées si les traitements ou fournisseurs changent.',
  },
  tn: {
    heading: 'المعلومات والوثائق',
    subtitle: 'الشفافية والثقة والمعلومات الرسمية لتطبيق DARNA CHEF.',
    titles: { privacy: 'سياسة الخصوصية', terms: 'الشروط والأحكام', about: 'حول التطبيق', developer: 'حول المطوّر' },
    descriptions: {
      privacy: 'شنوة البيانات اللي يستعملها التطبيق وكيفاش.',
      terms: 'قواعد استعمال التطبيق.',
      about: 'فكرة DARNA CHEF والخدمات اللي يقدّمها.',
      developer: 'معلومات على الجهة المطوّرة وحقوق التطبيق.',
    },
    updated: 'آخر تحيين: 27 ديسمبر 2026',
    back: 'الرجوع للمعلومات',
    website: 'الموقع الرسمي',
    privacy: [
      ['1. شكون مسؤول على التطبيق؟', 'DARNA CHEF تطبيق للطبخ الذكي على https://chef.darnamall.tn/. الصفحة هاذي تفسّر أنواع البيانات اللي تستعملها الوظائف الموجودة حالياً.'],
      ['2. المعلومات اللي تعطينا إياها', 'حسب الوظائف اللي تستعملها، التطبيق ينجم يعالج اسم العرض، البريد الإلكتروني اللي يجي من Google وقت الدخول، اللغة، المدينة، عدد أفراد العائلة، التفضيلات الغذائية والحساسيات، الوصفات المحفوظة، قائمة الشراء، برنامج الوجبات، مكونات المونة، والمحتوى اللي تنشره في المجتمع أو تبعثه كاقتراح وصفة.'],
      ['3. المساعد الذكي والمحادثات', 'وقت تستعمل المساعد، رسائلك والسياق اللازم للإجابة، كيف الوصفة أو مكونات المونة أو التفضيلات والحساسيات اللي تشاركها، ينجم يتبعث لخدمة Google Gemini باش تولّد إجابة. ما تبعثش معلومات حساسة موش لازمة للسؤال.'],
      ['4. الصوت والميكروفون', 'الوظائف الصوتية تستحق إذن الميكروفون وقت تفعّلها. الصوت أو النص المستخرج منو ينجم يتعالج عبر خدمات Google المستعملة للتعرّف على الكلام والمحادثة المباشرة وتوليد الصوت. تنجم ترفض إذن الميكروفون من إعدادات جهازك، أما بعض الوظائف الصوتية وقتها ما تخدمش.'],
      ['5. التخزين ومزوّدو الخدمات', 'التطبيق يستعمل Firebase Authentication للدخول وCloud Firestore لمزامنة بعض بيانات الحساب والملف الشخصي والمونة والقوائم والبرامج والمجتمع. ويستعمل Google Gemini لوظائف الذكاء الاصطناعي. المزوّدين هاذم يعالجوا البيانات اللازمة لخدماتهم حسب شروطهم وسياساتهم.'],
      ['6. الموقع والخدمات المرتبطة بيه', 'كان تختار تستعمل تحديد الموقع، إحداثيات جهازك تنجم تتستعمل للحصول على معلومات كيف الطقس. والمدينة المختارة في الملف الشخصي تنجم تتستعمل لعرض معلومات محلية ومواقيت الصلاة. تنجم ترفض إذن الموقع وتختار المدينة يدوياً.'],
      ['7. الحفظ والحماية', 'البيانات المتزامنة تبقى مرتبطة بحسابك إلى أن تتحذف بالوظائف المتاحة أو حسب آليات المزوّد المعني. التطبيق يستعمل ضوابط وصول وإجراءات تقنية، أما حتى خدمة على الإنترنت ما تنجمش تضمن حماية مطلقة.'],
      ['8. حقوقك واختياراتك', 'تنجم تبدّل معلومات الملف الشخصي من التطبيق، وتمنع الميكروفون أو الموقع من إعدادات جهازك، وتنجم تطلب حذف بياناتك أو حسابك عبر التواصل من الموقع الرسمي. بعض البيانات تنجم تبقى محفوظة إذا القانون يفرض هذا أو لمعالجة طلب مفتوح.'],
      ['9. الأطفال', 'التطبيق موش موجّه لجمع بيانات شخصية من الأطفال عن قصد من غير موافقة الولي أو الممثل القانوني وقت تكون مطلوبة.'],
      ['10. التحيينات والاتصال', 'السياسة هاذي تنجم تتبدّل مع تطوّر التطبيق أو خدمات المزوّدين. تاريخ آخر تحيين تلقاه فوق. للاستفسار على الخصوصية، استعمل الموقع الرسمي: https://chef.darnamall.tn/.'],
    ],
    terms: [
      ['1. قبول الشروط', 'باستعمال DARNA CHEF أو الدخول ليه، إنت توافق على الشروط هاذي. كان ما توافقش، أوقف استعمال التطبيق.'],
      ['2. الحساب والمعلومات', 'إنت مسؤول على صحة المعلومات اللي تدخلها وعلى حماية حسابك وعلى النشاط اللي يصير من خلاله. ما تستعملش هوية شخص آخر.'],
      ['3. الاستعمال المسموح', 'تستعمل التطبيق حسب القانون، وتحترم بقية المستخدمين، وما تحاولش تعطّل أو تتجاوز أو تضرّ الأنظمة أو الحسابات أو البيانات.'],
      ['4. اقتراحات الذكاء الاصطناعي', 'إجابات المساعد والوصفات والكميات والبدائل والتقديرات الغذائية معلومات للمساعدة فقط. تنجم تحتوي أخطاء أو تكون ناقصة. تثبّت من المكونات ووقت وحرارة الطهي والمعلومات المهمة قبل التطبيق.'],
      ['5. الحساسية وسلامة الغذاء', 'إنت مسؤول على التثبت من مسببات الحساسية والتلوث المتبادل وصلاحية الأكل وحفظه وطيبه بالطريقة المناسبة. ما تعتمدش على إجابة الذكاء الاصطناعي وحدها في قرار يخص حساسية أو مرض أو حالة صحية. وقت الشك، استشر مختص.'],
      ['6. محتوى المستخدمين', 'إنت مسؤول على الوصفات والتعليقات والصور والاقتراحات اللي تنشرها، ولازم تكون عندك الحقوق اللازمة وما تنشرش محتوى مخالف للقانون أو مضلّل أو خطر أو يعتدي على حقوق غيرك.'],
      ['7. الملكية الفكرية', 'علامة DARNA CHEF وهويتها البصرية وواجهاتها ونصوصها وعناصرها البرمجية محمية بالقوانين المعمول بها. ممنوع نسخها أو استغلالها من غير ترخيص.'],
      ['8. توفر الخدمة والتحديثات', 'الوظائف تنجم تتبدّل أو تتوقف أو تتحسّن. الوصول ينجم ينقطع وقتياً للصيانة أو الحماية أو مشاكل الشبكة أو توقف مزوّد خدمة خارجي.'],
      ['9. حدود المسؤولية', 'في الحدود اللي يسمح بيها القانون، DARNA CHEF ما يضمنش اللي كل إجابة مولّدة صحيحة أو مناسبة لكل حالة، وما يعوّضش شيف محترف أو مختص تغذية أو مهني صحة. حقوق المستهلك الإلزامية تبقى محفوظة.'],
      ['10. تغيير الشروط', 'الشروط تنجم تتحدّث. مواصلة استعمال التطبيق بعد نشر نسخة جديدة تعني الاطلاع عليها، في الحدود اللي يسمح بيها القانون.'],
    ],
    about: [
      ['طبخ أسهل وأذكى', 'DARNA CHEF تطبيق يجمع الوصفات وتنظيم الحياة اليومية والمساعدة الذكية باش يرافقك في المطبخ.'],
      ['هوية تونسية', 'المشروع يحتفي بالمطبخ التونسي وتراث الجهات، ويقدّم زادة أفكار ووصفات من مطابخ أخرى.'],
      ['مساعدك الشخصي', 'المساعد ينجم يجاوب على أسئلتك ويرافقك في تحضير الأكل ويدعم بعض التفاعلات الصوتية. كل مستخدم ينجم يختار الاسم اللي يحب ينادي بيه مساعده.'],
      ['المونة متاعك', 'أدوات المونة تعاونك تنظّم المكونات والكميات وتلقى أفكار حسب الموجود عندك. الوظائف تنجم تتطوّر مع التحديثات.'],
      ['الإصدار والموقع', 'التطبيق: DARNA CHEF. السنة: 2026. الموقع الرسمي: https://chef.darnamall.tn/.'],
    ],
    developer: [
      ['الجهة المطوّرة', 'DARNA CHEF — مشروع مستقل في تكنولوجيا الطبخ.'],
      ['التطوير', 'تصميم وتطوير منتج DARNA CHEF. المعلومات الشخصية للمطوّر موش منشورة في الصفحة هاذي.'],
      ['الملكية', '© 2026 DARNA CHEF. جميع الحقوق محفوظة، مع احترام تراخيص المكونات والمحتويات التابعة لأطراف أخرى.'],
      ['الاتصال الرسمي', 'لأي استفسار على التطبيق أو خدمتو أو البيانات الشخصية، استعمل الموقع الرسمي: https://chef.darnamall.tn/.'],
    ],
    footer: 'المعلومات هاذي تصف الوظائف اللي تم تحديدها حالياً في التطبيق. يلزم مراجعتها إذا تبدّلت طريقة معالجة البيانات أو مزوّدي الخدمات.',
  },
  en: {
    heading: 'Information & documents',
    subtitle: 'Transparency, trust and official DARNA CHEF information.',
    titles: { privacy: 'Privacy Policy', terms: 'Terms & Conditions', about: 'About the App', developer: 'About the Developer' },
    descriptions: {
      privacy: 'Personal data and how services are used.',
      terms: 'Rules for using the application.',
      about: 'Our mission and application features.',
      developer: 'Publisher, ownership and official contact.',
    },
    updated: 'Last updated: December 27, 2026',
    back: 'Back to information',
    website: 'Official website',
    privacy: [
      ['1. Scope', 'DARNA CHEF is a smart cooking application available at https://chef.darnamall.tn/. This page describes data categories used by the features currently identified in the application.'],
      ['2. Information you provide', 'Depending on the features you use, the app may process your display name, Google-provided email address at sign-in, language, city, household size, dietary preferences, allergies, saved recipes, shopping lists, meal plans, pantry ingredients, and content you publish in the community or submit as a recipe suggestion.'],
      ['3. AI assistant and conversations', 'When you use the cooking assistant, your messages and relevant context you choose to share — such as recipe context, pantry ingredients, preferences or allergies — may be sent to Google Gemini to generate a response. Do not submit sensitive information that is not needed for your request.'],
      ['4. Voice and microphone', 'Voice features require microphone permission when enabled. Audio data or its transcription may be processed by Google services used for speech recognition, live conversation or speech generation. You can deny microphone access in your device settings; some voice features will then be unavailable.'],
      ['5. Storage and service providers', 'The app uses Firebase Authentication for sign-in and Cloud Firestore to synchronize certain account, profile, pantry, list, planning and community data. Google Gemini is used for AI features. These providers process data needed to deliver their services under their own terms and policies.'],
      ['6. Location and contextual services', 'If you choose to use location, your device coordinates may be used to obtain contextual information such as weather. The city selected in your profile may also be used to display local information and prayer times. You can deny location permission and select a city manually.'],
      ['7. Retention and security', 'Synchronized data remains associated with your account until deleted through available features or under the relevant provider’s mechanisms. The app uses access controls and technical measures, but no online service can guarantee absolute security.'],
      ['8. Your choices and rights', 'You can edit profile information available in the app, restrict microphone or location access through your device, and request deletion of your data or account using the official website contact route. Some data may be retained where required by law or to handle an ongoing request.'],
      ['9. Children', 'DARNA CHEF is not designed to knowingly collect children’s personal data without the consent of a parent or legal guardian where required.'],
      ['10. Changes and contact', 'This policy may be updated as the app or its providers change. The update date appears at the top of this page. For privacy questions, visit https://chef.darnamall.tn/.'],
    ],
    terms: [
      ['1. Acceptance', 'By accessing or using DARNA CHEF, you agree to these terms. If you do not agree, stop using the application.'],
      ['2. Accounts and information', 'You are responsible for the accuracy of information you provide, keeping your account secure and activity performed through it. Do not impersonate another person.'],
      ['3. Acceptable use', 'Use the app lawfully, respect other users and do not attempt to disrupt, bypass or compromise DARNA CHEF systems, accounts or data.'],
      ['4. AI-generated guidance', 'Assistant responses, recipes, quantities, substitutions and nutrition estimates are informational aids. They may be inaccurate or incomplete. Check ingredients, cooking times and temperatures, and important details before relying on them.'],
      ['5. Allergies and food safety', 'You are responsible for checking allergens, cross-contamination risks, food freshness and storage, and appropriate cooking. Do not rely solely on AI-generated responses for decisions involving allergies, illness or medical conditions. Consult a qualified professional when in doubt.'],
      ['6. User content', 'You are responsible for recipes, comments, photos and suggestions you publish. You must have the necessary rights and must not publish unlawful, misleading, dangerous or infringing content.'],
      ['7. Intellectual property', 'The DARNA CHEF brand, visual identity, interfaces, text and software elements are protected by applicable laws. Unauthorized reproduction or exploitation is prohibited.'],
      ['8. Availability and changes', 'Features may be changed, suspended or improved. Access may be temporarily interrupted for maintenance, security, network failures or third-party provider outages.'],
      ['9. Limitation', 'To the extent permitted by law, DARNA CHEF does not guarantee every generated response is accurate or suitable for every situation and does not replace a professional chef, nutritionist or healthcare professional. Mandatory consumer rights remain unaffected.'],
      ['10. Changes to terms', 'These terms may be updated. Continued use after a new version is published indicates acknowledgement of it to the extent permitted by law.'],
    ],
    about: [
      ['Smarter, simpler cooking', 'DARNA CHEF is a culinary application combining recipes, everyday organization and intelligent assistance to support people in their kitchens.'],
      ['A Tunisian identity', 'The project celebrates Tunisian culinary heritage and regional specialties while also offering inspiration from other cuisines.'],
      ['Your personal assistant', 'The cooking assistant can answer questions, guide preparation and support selected voice interactions. Each user can choose the name they want to call their assistant.'],
      ['Your pantry', 'Pantry tools help organize ingredients, track quantities and discover ideas based on what is available. Features may evolve through updates.'],
      ['Version and website', 'Application: DARNA CHEF. Year: 2026. Official website: https://chef.darnamall.tn/.'],
    ],
    developer: [
      ['Publisher', 'DARNA CHEF — an independent culinary technology project.'],
      ['Development', 'Product design and development of DARNA CHEF. The developer’s personal details are not published on this page.'],
      ['Ownership', '© 2026 DARNA CHEF. All rights reserved, subject to applicable licenses for third-party components and content.'],
      ['Official contact', 'For questions about the application, its operation or personal data, use the official website: https://chef.darnamall.tn/.'],
    ],
    footer: 'This information describes features currently identified in the application. It should be reviewed if data practices or service providers change.',
  },
};

const icons: Record<PageId, React.ComponentType<{ className?: string }>> = {
  privacy: ShieldCheck,
  terms: FileText,
  about: Info,
  developer: BookOpen,
};

export const LegalPages: React.FC<{ language: Language }> = ({ language }) => {
  const [active, setActive] = useState<PageId | null>(null);
  const c = copy[language] || copy.fr;
  const pages: PageId[] = ['privacy', 'terms', 'about', 'developer'];

  return (
    <section className="rounded-2xl bg-white border border-[#E5DECB] p-5 space-y-4">
      <div>
        <h3 className="font-semibold text-sm text-[#0A3D2E]">{c.heading}</h3>
        <p className="text-xs text-[#52625B] mt-1">{c.subtitle}</p>
      </div>
      {!active ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {pages.map((id) => {
            const Icon = icons[id];
            return (
              <button key={id} type="button" onClick={() => setActive(id)}
                className="min-h-[76px] rounded-xl border border-[#E5DECB] bg-[#FAF7F0] hover:border-[#C6973B] hover:bg-[#F3EEE3] p-3.5 flex items-center gap-3 text-start transition-colors">
                <span className="w-10 h-10 rounded-xl bg-[#0A3D2E] text-[#DFB968] flex items-center justify-center shrink-0"><Icon className="w-5 h-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[#0A3D2E]">{c.titles[id]}</span>
                  <span className="block text-xs text-[#52625B] mt-1">{c.descriptions[id]}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#9C6812] shrink-0 rtl:rotate-180" />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <button type="button" onClick={() => setActive(null)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#0A3D2E] hover:text-[#9C6812]">
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {c.back}
          </button>
          <div className="rounded-2xl bg-[#0A3D2E] text-[#FAF7F0] p-5">
            <div className="text-[#DFB968] text-xs font-semibold tracking-wide">DARNA CHEF · 2026</div>
            <h4 className="font-display text-xl font-bold mt-2">{c.titles[active]}</h4>
            <p className="text-[11px] text-[#FAF7F0]/70 mt-2">{c.updated}</p>
          </div>
          <div className="space-y-4">
            {c[active].map(([title, body]) => (
              <article key={title} className="space-y-1.5">
                <h5 className="text-sm font-bold text-[#0A3D2E]">{title}</h5>
                <p className="text-xs sm:text-sm leading-6 text-[#52625B] whitespace-pre-line">{body}</p>
              </article>
            ))}
          </div>
          <a href="https://chef.darnamall.tn/" target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#9C6812] underline underline-offset-4">
            {c.website} <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <p className="text-[10px] leading-5 text-[#7B877F] border-t border-[#E5DECB] pt-3">{c.footer}</p>
        </div>
      )}
    </section>
  );
};
