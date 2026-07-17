"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  ShieldCheck,
  Scale,
  Building2,
  Phone,
  ShieldAlert,
} from "lucide-react";
import LanguageSelector from "@/components/layout/LanguageSelector";

const content = {
  en: {
    title: "Terms and Conditions",
    subtitle: "Terms of Service & Lawful Compliance Obligations",
    lastUpdated: "Last Updated: June 18, 2026",
    backBtn: "Back to Login",
    goBack: "Go Back",
    sections: [
      {
        id: "agreement",
        title: "1. Acceptance of Terms",
        icon: ShieldCheck,
        content: `Welcome to the Annsetu Cold Storage Dashboard (the "Platform"), operated by PN Annsetu Network Private Limited ("Annsetu", "we", "us", or "our"). By registering for, logging into, or accessing our dashboard services, you ("User", "Operator", or "Customer") agree to be bound by these Terms and Conditions ("Terms"). If you do not agree, you must immediately cease using the Platform.
        
        These Terms constitute a legally binding agreement between you and Annsetu, governing your access and usage of the warehouse stock, ledger billing, and onboarding management systems.`,
      },
      {
        id: "account",
        title: "2. Account Security & Verification",
        icon: FileText,
        content: `To access the platform, you must register a Cold Storage Facility account. You represent and warrant that:
        • All registration information you submit is truthful and accurate.
        • You are responsible for safeguarding your credentials (passwords, OTP keys) and all actions performed under your account.
        • You must notify us immediately of any unauthorized access or breach of security.
        • Portal sessions automatically expire after 30 minutes of inactivity to protect stored records.`,
      },
      {
        id: "compliance",
        title: "3. Mandatory DPDP Consent & Lawful Processing",
        icon: Scale,
        content: `Under the Digital Personal Data Protection (DPDP) Act, 2023, the Cold Storage Operator acts as a "Data Fiduciary" for the personal data of farmers and vendors onboarded onto the platform.
        • Consent Verification: Before entering any personal data (Name, Father's Name, Phone, Aadhaar, PAN, Bank Accounts) of a Farmer or Vendor, you MUST obtain explicit, verifiable, informed, and unambiguous consent from that individual.
        • Notice Presentation: You must present the localized DPDP Notice outlining why their data is processed (lot management, interest calculation, SMS updates) and verify they have checked the consent declaration.
        • Grievance Record: You must log and track consent records in accordance with platform configurations.`,
      },
      {
        id: "usage",
        title: "4. Permitted Use & Operational Records",
        icon: Building2,
        content: `The Platform is provided to manage cold storage warehouse lots.
        • Accuracy: Operators are solely responsible for verifying the accuracy of inbound potato/commodity packet volumes, weights, and grade assessments during Amad lot creation.
        • Transference: Any Sauda (sales) commitments and Nikasi (dispatch dispatches) recorded on the platform must represent authentic physical transactions.
        • Liability: Annsetu acts solely as a technical service provider and Data Processor. We are not a party to commercial transactions between operators, farmers, and vendors.`,
      },
      {
        id: "liability",
        title: "5. Disclaimers & Limitation of Liability",
        icon: ShieldAlert,
        content: `TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE INDIAN LAW:
        • "As Is" Warranty: The Platform is provided on an "as is" and "as available" basis without warranties of any kind.
        • Operational Risks: Annsetu is not liable for physical commodity spoilage, weight loss due to dehydration, cold chamber mechanical failure, power fluctuations, or market price changes of agricultural commodities.
        • Cap on Liability: In no event shall Annsetu's aggregate liability exceed the subscription fees paid by you to us in the three (3) months preceding the claim.`,
      },
      {
        id: "termination",
        title: "6. Suspension & Account Termination",
        icon: FileText,
        content: `We reserve the right to suspend or terminate your portal access at our sole discretion, without notice, if:
        • You violate these Terms or applicable local laws (including the IT Act 2000 and the DPDP Act 2023).
        • You upload fraudulent transaction records, non-consensual personal files, or attempt to bypass cryptographic field safeguards.
        • You fail to pay subscription invoices in a timely manner.`,
      },
      {
        id: "governing",
        title: "7. Governing Law & Dispute Resolution",
        icon: Phone,
        content: `These Terms shall be governed by and construed in accordance with the laws of India.
        • Jurisdiction: Any dispute, claim, or controversy arising out of or relating to these Terms or the Platform shall be subject to the exclusive jurisdiction of the competent courts in India.
        • Severability: If any provision of these Terms is found invalid or unenforceable, the remaining provisions shall continue in full force.
        • Support Contact: For query resolution, contact our technical support at support@annsetu.in.`,
      },
    ],
  },
  hi: {
    title: "नियम और शर्तें",
    subtitle: "सेवा की शर्तें और कानूनी अनुपालन दायित्व",
    lastUpdated: "अंतिम अपडेट: 18 जून, 2026",
    backBtn: "लॉगिन पर वापस जाएं",
    goBack: "पीछे जाएं",
    sections: [
      {
        id: "agreement",
        title: "1. शर्तों की स्वीकृति",
        icon: ShieldCheck,
        content: `पीएन एनसेतु नेटवर्क प्राइवेट लिमिटेड ("एनसेतु", "हम", या "हमारा") द्वारा संचालित एनसेतु कोल्ड स्टोरेज डैशबोर्ड ( "प्लेटफॉर्म") में आपका स्वागत है। हमारे डैशबोर्ड सेवाओं के लिए पंजीकरण, लॉगिन या उपयोग करके, आप ("उपयोगकर्ता", "ऑपरेटर", या "ग्राहक") इन नियमों और शर्तों ("शर्तों") से बाध्य होने के लिए सहमत हैं। यदि आप सहमत नहीं हैं, तो आपको तुरंत प्लेटफॉर्म का उपयोग बंद कर देना चाहिए।
        
        ये शर्तें आपके और एनसेतु के बीच एक कानूनी रूप से बाध्यकारी समझौता हैं, जो आपके वेयरहाउस स्टॉक, बहीखाता बिलिंग और ऑनबोर्डिंग प्रबंधन प्रणालियों के उपयोग को नियंत्रित करती हैं।`,
      },
      {
        id: "account",
        title: "2. खाता सुरक्षा और सत्यापन",
        icon: FileText,
        content: `प्लेटफॉर्म तक पहुंचने के लिए, आपको एक कोल्ड स्टोरेज सुविधा खाते को पंजीकृत करना होगा। आप प्रतिनिधित्व करते हैं और वारंट करते हैं कि:
        • आपके द्वारा सबमिट की गई सभी पंजीकरण जानकारी सच्ची और सटीक है।
        • आप अपने क्रेडेंशियल्स (पासवर्ड, ओटीपी कुंजी) को सुरक्षित रखने और अपने खाते के तहत की गई सभी गतिविधियों के लिए जिम्मेदार हैं।
        • किसी भी अनधिकृत पहुंच या सुरक्षा उल्लंघन के बारे में आपको तुरंत हमें सूचित करना होगा।
        • संग्रहीत रिकॉर्ड की सुरक्षा के लिए पोर्टल सत्र 30 मिनट की निष्क्रियता के बाद स्वतः समाप्त हो जाते हैं।`,
      },
      {
        id: "compliance",
        title: "3. अनिवार्य DPDP सहमति और वैध प्रसंस्करण",
        icon: Scale,
        content: `डिजिटल व्यक्तिगत डेटा संरक्षण (DPDP) अधिनियम, 2023 के तहत, कोल्ड स्टोरेज ऑपरेटर प्लेटफॉर्म पर किसानों और विक्रेताओं के ऑनबोर्ड किए गए व्यक्तिगत डेटा के लिए "डेटा फिड्यूशियरी" (डेटा ट्रस्टी) के रूप में कार्य करता है।
        • सहमति सत्यापन: किसान या विक्रेता के किसी भी व्यक्तिगत डेटा (नाम, पिता का नाम, फोन, आधार, पैन, बैंक खाते) को दर्ज करने से पहले, आपको उस व्यक्ति से स्पष्ट, सत्यापन योग्य, सूचित और स्पष्ट सहमति प्राप्त करनी होगी।
        • नोटिस प्रस्तुति: आपको स्थानीयकृत DPDP नोटिस प्रस्तुत करना होगा जिसमें बताया गया हो कि उनके डेटा को क्यों संसाधित किया जाता है (लॉट प्रबंधन, ब्याज की गणना, एसएमएस अपडेट) और सत्यापित करें कि उन्होंने सहमति घोषणा की जांच की है।
        • शिकायत रिकॉर्ड: आपको प्लेटफॉर्म कॉन्फ़िगरेशन के अनुसार सहमति रिकॉर्ड को लॉग और ट्रैक करना होगा।`,
      },
      {
        id: "usage",
        title: "4. अनुमत उपयोग और परिचालन रिकॉर्ड",
        icon: Building2,
        content: `प्लेटफ़ॉर्म कोल्ड स्टोरेज वेयरहाउस लॉट को प्रबंधित करने के लिए प्रदान किया जाता है।
        • सटीकता: ऑपरेटर आमद लॉट निर्माण के दौरान आने वाले आलू/वस्तु पैकेट मात्रा, वजन और ग्रेड आकलन की सटीकता की पुष्टि करने के लिए पूरी तरह जिम्मेदार हैं।
        • प्रेषण: प्लेटफ़ॉर्म पर दर्ज किए गए कोई भी सौदा (सौदे) और निकासी (प्रेषण) वास्तविक भौतिक लेनदेन का प्रतिनिधित्व करने चाहिए।
        • उत्तरदायित्व: एनसेतु केवल एक तकनीकी सेवा प्रदाता और डेटा प्रोसेसर के रूप में कार्य करता है। हम ऑपरेटरों, किसानों और विक्रेताओं के बीच व्यावसायिक लेनदेन के पक्षकार नहीं हैं।`,
      },
      {
        id: "liability",
        title: "5. अस्वीकरण और दायित्व की सीमा",
        icon: ShieldAlert,
        content: `लागू भारतीय कानून द्वारा अनुमत अधिकतम सीमा तक:
        • "जैसी है" वारंटी: प्लेटफ़ॉर्म "जैसी है" और "जैसी उपलब्ध है" के आधार पर बिना किसी वारंटी के प्रदान किया जाता है।
        • परिचालन जोखिम: एनसेतु भौतिक कृषि उपज के खराब होने, निर्जलीकरण के कारण वजन घटने, कोल्ड चैंबर यांत्रिक विफलता, बिजली के उतार-चढ़ाव, या कृषि उपज की बाजार कीमतों में बदलाव के लिए उत्तरदायी नहीं है।
        • दायित्व की सीमा: किसी भी स्थिति में एनसेतु का कुल दायित्व दावा से पहले के तीन (3) महीनों में आपके द्वारा हमें भुगतान की गई सदस्यता शुल्क से अधिक नहीं होगा।`,
      },
      {
        id: "termination",
        title: "6. खाता निलंबन और समाप्ति",
        icon: FileText,
        content: `यदि हम अपने विवेकाधिकार में, बिना किसी सूचना के आपके पोर्टल तक पहुंच को निलंबित या समाप्त करने का अधिकार सुरक्षित रखते हैं:
        • आप इन शर्तों या लागू स्थानीय कानूनों (आईटी अधिनियम 2000 और DPDP अधिनियम 2023 सहित) का उल्लंघन करते हैं।
        • आप धोखाधड़ी वाले लेनदेन रिकॉर्ड, गैर-सहमति वाले व्यक्तिगत दस्तावेज अपलोड करते हैं, या क्रिप्टोग्राफिक सुरक्षा उपायों को बायपास करने का प्रयास करते हैं।
        • आप समय पर सदस्यता बिलों का भुगतान करने में विफल रहते हैं।`,
      },
      {
        id: "governing",
        title: "7. शासी कानून और विवाद समाधान",
        icon: Phone,
        content: `इन शर्तों को भारत के कानूनों के अनुसार नियंत्रित और समझा जाएगा।
        • क्षेत्राधिकार: इन शर्तों या प्लेटफ़ॉर्म से उत्पन्न होने वाले किसी भी विवाद, दावे या विवाद को भारत में सक्षम न्यायालयों के अनन्य क्षेत्राधिकार के अधीन किया जाएगा।
        • पृथक्करणीयता: यदि इन शर्तों का कोई प्रावधान अमान्य या अप्रवर्तनीय पाया जाता है, तो शेष प्रावधान पूर्ण रूप से प्रभावी रहेंगे।
        • समर्थन संपर्क: किसी भी प्रश्न के समाधान के लिए, support@annsetu.in पर हमारे तकनीकी सहायता से संपर्क करें।`,
      },
    ],
  },
};

export default function TermsAndConditions() {
  const router = useRouter();
  const locale = useLocale();
  const activeLocale = content[locale] ? locale : "en";
  const t = content[activeLocale];
  const [activeSection, setActiveSection] = useState("agreement");

  const scrollToSection = (id) => {
    setActiveSection(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#FAF9F6",
        color: "#1E293B",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      {/* Sticky Header */}
      <header
        style={{
          position: "sticky",
          top: 0,
          backgroundColor: "rgba(255, 255, 255, 0.8)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid #E2E8F0",
          zIndex: 100,
          padding: "12px 24px",
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              onClick={() => router.back()}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 4,
                display: "flex",
                alignItems: "center",
                color: "#475569",
              }}
              aria-label={t.goBack}
            >
              <ArrowLeft size={20} />
            </button>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <img
                src="/ann-setu-logo.svg"
                alt="Annsetu"
                style={{ width: 28, height: 28 }}
              />
              <span style={{ fontSize: 16, fontWeight: 800, color: "#054d1d" }}>
                Annsetu
              </span>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <LanguageSelector />
            <Link
              href="/login"
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "#FFFFFF",
                backgroundColor: "#054d1d",
                padding: "8px 16px",
                borderRadius: 8,
                textDecoration: "none",
              }}
            >
              {t.backBtn}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, #054d1d 0%, #1e5e34 100%)",
          color: "#FFFFFF",
          padding: "48px 24px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
          <h1
            style={{
              fontSize: "2.25rem",
              fontWeight: 800,
              marginBottom: 12,
              letterSpacing: "-0.025em",
            }}
          >
            {t.title}
          </h1>
          <p
            style={{
              fontSize: "1.1rem",
              color: "#A7F3D0",
              fontWeight: 500,
              marginBottom: 8,
            }}
          >
            {t.subtitle}
          </p>
          <span style={{ fontSize: 12, color: "rgba(255, 255, 255, 0.7)" }}>
            {t.lastUpdated}
          </span>
        </div>
      </div>

      {/* Main Grid */}
      <main
        style={{
          maxWidth: 1200,
          margin: "40px auto",
          padding: "0 24px",
          display: "grid",
          gridTemplateColumns: "280px 1fr",
          gap: 40,
        }}
      >
        {/* Sidebar Index */}
        <aside
          style={{
            position: "sticky",
            top: 100,
            alignSelf: "start",
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          {t.sections.map((sec) => {
            const IconComponent = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                onClick={() => scrollToSection(sec.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 16px",
                  borderRadius: 10,
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                  fontSize: 13,
                  fontWeight: 600,
                  backgroundColor: isActive ? "#E6F4EA" : "transparent",
                  color: isActive ? "#054d1d" : "#475569",
                  transition: "all 0.2s ease",
                }}
              >
                <IconComponent size={16} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {sec.title}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Content Section */}
        <article
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 16,
            border: "1px solid #E2E8F0",
            boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05)",
            padding: 40,
            display: "flex",
            flexDirection: "column",
            gap: 32,
          }}
        >
          {t.sections.map((sec) => {
            const IconComponent = sec.icon;
            return (
              <section
                key={sec.id}
                id={sec.id}
                style={{
                  scrollMarginTop: 100,
                  borderBottom: "1px solid #F1F5F9",
                  paddingBottom: 32,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    marginBottom: 16,
                    color: "#054d1d",
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      backgroundColor: "#E6F4EA",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <IconComponent size={20} />
                  </div>
                  <h2 style={{ fontSize: 20, fontWeight: 700 }}>{sec.title}</h2>
                </div>
                <div
                  style={{
                    fontSize: 14,
                    lineHeight: 1.8,
                    color: "#475569",
                    whiteSpace: "pre-line",
                  }}
                >
                  {sec.content}
                </div>
              </section>
            );
          })}
        </article>
      </main>
    </div>
  );
}
