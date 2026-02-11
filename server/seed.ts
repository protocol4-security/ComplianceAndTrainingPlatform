import bcrypt from "bcryptjs";
import { storage } from "./storage";
import { db } from "./db";
import { users } from "@shared/schema";
import { eq } from "drizzle-orm";

export async function seedDatabase() {
  const existing = await storage.getUserByEmail("demo@protocol4.com");
  if (existing) {
    console.log("Seed data already exists, skipping...");
    return;
  }

  console.log("Seeding database...");

  const passwordHash = await bcrypt.hash("demo123", 10);

  const org = await storage.createOrganization({
    name: "Bright Smile Dental",
    address: "123 Main Street, Suite 200, Austin, TX 78701",
    calendarYearStartMonth: 1,
  });

  const owner = await storage.createUser({
    orgId: org.id,
    email: "demo@protocol4.com",
    name: "Dr. Sarah Chen",
    role: "OWNER",
    jobFunction: "Dentist",
    hireDate: new Date("2020-03-15"),
    isActive: true,
    passwordHash,
  });

  const admin = await storage.createUser({
    orgId: org.id,
    email: "admin@protocol4.com",
    name: "Maria Rodriguez",
    role: "OFFICE_ADMIN",
    jobFunction: "Office Manager",
    hireDate: new Date("2021-01-10"),
    isActive: true,
    passwordHash,
  });

  const compOfficer = await storage.createUser({
    orgId: org.id,
    email: "compliance@protocol4.com",
    name: "James Wilson",
    role: "COMPLIANCE_OFFICER",
    jobFunction: "Hygienist",
    hireDate: new Date("2021-06-01"),
    isActive: true,
    passwordHash,
  });

  const staff1 = await storage.createUser({
    orgId: org.id,
    email: "lisa@protocol4.com",
    name: "Lisa Park",
    role: "STAFF",
    jobFunction: "Hygienist",
    hireDate: new Date("2022-02-14"),
    isActive: true,
    passwordHash,
  });

  const staff2 = await storage.createUser({
    orgId: org.id,
    email: "tom@protocol4.com",
    name: "Tom Bradley",
    role: "STAFF",
    jobFunction: "Assistant",
    hireDate: new Date("2023-08-01"),
    isActive: true,
    passwordHash,
  });

  const staff3 = await storage.createUser({
    orgId: org.id,
    email: "nina@protocol4.com",
    name: "Nina Patel",
    role: "STAFF",
    jobFunction: "Front Desk",
    hireDate: new Date("2023-11-15"),
    isActive: true,
    passwordHash,
  });

  await storage.updateOrganization(org.id, { complianceOfficerUserId: compOfficer.id });

  const hipaaModules = [
    {
      track: "HIPAA" as const,
      title: "Privacy Rule Fundamentals",
      version: "2.1",
      estMinutes: 45,
      contentMarkdown: `<h2>HIPAA Privacy Rule</h2>
<p>The HIPAA Privacy Rule establishes national standards to protect individuals' medical records and other individually identifiable health information (known as Protected Health Information or PHI).</p>
<h3>Key Concepts</h3>
<ul>
<li><strong>Protected Health Information (PHI)</strong>: Any individually identifiable health information held or transmitted by a covered entity.</li>
<li><strong>Covered Entities</strong>: Health plans, health care clearinghouses, and health care providers who transmit health information electronically.</li>
<li><strong>Business Associates</strong>: Persons or entities that perform functions involving the use or disclosure of PHI on behalf of a covered entity.</li>
</ul>
<h3>Patient Rights Under the Privacy Rule</h3>
<ol>
<li>Right to access their PHI</li>
<li>Right to request amendments to their PHI</li>
<li>Right to an accounting of disclosures</li>
<li>Right to request restrictions on uses and disclosures</li>
<li>Right to receive confidential communications</li>
</ol>
<h3>Permitted Uses and Disclosures</h3>
<p>PHI may be used or disclosed for treatment, payment, and healthcare operations without patient authorization. All other uses require written authorization from the patient.</p>`,
    },
    {
      track: "HIPAA" as const,
      title: "Security Rule Essentials",
      version: "2.0",
      estMinutes: 50,
      contentMarkdown: `<h2>HIPAA Security Rule</h2>
<p>The Security Rule requires covered entities to maintain reasonable and appropriate administrative, technical, and physical safeguards for protecting electronic PHI (ePHI).</p>
<h3>Three Types of Safeguards</h3>
<h4>Administrative Safeguards</h4>
<ul>
<li>Security management processes</li>
<li>Assigned security responsibility</li>
<li>Workforce security training</li>
<li>Information access management</li>
<li>Contingency planning</li>
</ul>
<h4>Physical Safeguards</h4>
<ul>
<li>Facility access controls</li>
<li>Workstation use policies</li>
<li>Workstation security</li>
<li>Device and media controls</li>
</ul>
<h4>Technical Safeguards</h4>
<ul>
<li>Access controls (unique user IDs, encryption)</li>
<li>Audit controls</li>
<li>Integrity controls</li>
<li>Transmission security</li>
</ul>`,
    },
    {
      track: "HIPAA" as const,
      title: "Breach Notification",
      version: "1.5",
      estMinutes: 30,
      contentMarkdown: `<h2>Breach Notification Rule</h2>
<p>The Breach Notification Rule requires covered entities and business associates to provide notification following a breach of unsecured PHI.</p>
<h3>What Constitutes a Breach?</h3>
<p>An impermissible use or disclosure that compromises the security or privacy of PHI. A risk assessment must consider:</p>
<ol>
<li>Nature and extent of PHI involved</li>
<li>The unauthorized person who used or received the PHI</li>
<li>Whether PHI was actually acquired or viewed</li>
<li>Extent to which the risk to PHI has been mitigated</li>
</ol>
<h3>Notification Requirements</h3>
<ul>
<li><strong>Individual Notice</strong>: Within 60 days of discovery</li>
<li><strong>HHS Notice</strong>: Annually for breaches affecting fewer than 500 individuals; within 60 days for 500+</li>
<li><strong>Media Notice</strong>: Required for breaches affecting 500+ individuals in a state</li>
</ul>`,
    },
    {
      track: "HIPAA" as const,
      title: "Minimum Necessary Standard",
      version: "1.3",
      estMinutes: 25,
      contentMarkdown: `<h2>Minimum Necessary Standard</h2>
<p>The Minimum Necessary Standard requires covered entities to make reasonable efforts to limit PHI to the minimum necessary to accomplish the intended purpose.</p>
<h3>When Does It Apply?</h3>
<p>This standard applies to all uses and disclosures <em>except</em>:</p>
<ul>
<li>Disclosures to or requests by a health care provider for treatment</li>
<li>Uses or disclosures made to the individual</li>
<li>Disclosures made pursuant to an authorization</li>
<li>Uses or disclosures required for HIPAA compliance</li>
<li>Disclosures to HHS for enforcement</li>
</ul>
<h3>Implementation Steps</h3>
<ol>
<li>Identify who needs access to PHI</li>
<li>Define the level of access for each role</li>
<li>Implement role-based access controls</li>
<li>Regularly review and audit access</li>
</ol>`,
    },
    {
      track: "HIPAA" as const,
      title: "Patient Rights",
      version: "1.8",
      estMinutes: 35,
      contentMarkdown: `<h2>Patient Rights Under HIPAA</h2>
<p>HIPAA gives patients significant rights regarding their health information.</p>
<h3>Core Rights</h3>
<h4>Right to Access</h4>
<p>Patients have the right to inspect and obtain a copy of their PHI maintained in a designated record set. The covered entity must act within 30 days of the request.</p>
<h4>Right to Amendment</h4>
<p>Patients may request amendments to their PHI if they believe it is incorrect or incomplete. The entity has 60 days to respond.</p>
<h4>Right to Accounting of Disclosures</h4>
<p>Patients can request a list of disclosures of their PHI made by the covered entity in the prior six years.</p>
<h4>Right to Request Restrictions</h4>
<p>Patients may request restrictions on uses and disclosures of their PHI for treatment, payment, or healthcare operations.</p>
<h4>Right to Confidential Communications</h4>
<p>Patients can request to receive communications about their health information by alternative means or at alternative locations.</p>`,
    },
  ];

  const oshaModules = [
    {
      track: "OSHA" as const,
      title: "Bloodborne Pathogens",
      version: "3.0",
      estMinutes: 60,
      contentMarkdown: `<h2>Bloodborne Pathogens Standard (29 CFR 1910.1030)</h2>
<p>This standard is designed to protect workers from health hazards caused by bloodborne pathogens and to reduce their risk of exposure.</p>
<h3>Key Bloodborne Pathogens</h3>
<ul>
<li><strong>HBV</strong> (Hepatitis B Virus)</li>
<li><strong>HCV</strong> (Hepatitis C Virus)</li>
<li><strong>HIV</strong> (Human Immunodeficiency Virus)</li>
</ul>
<h3>Exposure Control Plan</h3>
<p>Every dental practice must have a written Exposure Control Plan that includes:</p>
<ol>
<li>Exposure determination by job classification</li>
<li>Schedule and method of implementation</li>
<li>Procedure for evaluating exposure incidents</li>
</ol>
<h3>Universal Precautions</h3>
<p>Treat all human blood and certain body fluids as if known to be infectious. This is the foundation of infection control in dental settings.</p>`,
    },
    {
      track: "OSHA" as const,
      title: "Hazard Communication (GHS)",
      version: "2.2",
      estMinutes: 40,
      contentMarkdown: `<h2>Hazard Communication Standard (HazCom/GHS)</h2>
<p>The Hazard Communication Standard ensures that chemical hazards in the workplace are identified and communicated to all workers.</p>
<h3>Key Requirements</h3>
<ul>
<li><strong>Safety Data Sheets (SDS)</strong>: Must be maintained for every hazardous chemical in the workplace</li>
<li><strong>Labels</strong>: All containers must be properly labeled with GHS-compliant labels</li>
<li><strong>Training</strong>: Workers must be trained on chemical hazards before exposure</li>
</ul>
<h3>GHS Label Elements</h3>
<ol>
<li>Product identifier</li>
<li>Signal word (Danger or Warning)</li>
<li>Hazard statements</li>
<li>Pictograms</li>
<li>Precautionary statements</li>
<li>Supplier identification</li>
</ol>
<h3>Common Dental Office Chemicals</h3>
<p>Dental offices commonly use glutaraldehyde, formaldehyde, mercury, nitrous oxide, and various disinfectants - all requiring proper SDS documentation.</p>`,
    },
    {
      track: "OSHA" as const,
      title: "Personal Protective Equipment (PPE)",
      version: "2.0",
      estMinutes: 35,
      contentMarkdown: `<h2>Personal Protective Equipment</h2>
<p>PPE is equipment worn to minimize exposure to hazards that cause serious workplace injuries and illnesses.</p>
<h3>PPE in Dental Settings</h3>
<ul>
<li><strong>Gloves</strong>: Examination gloves for patient contact; heavy-duty utility gloves for cleaning</li>
<li><strong>Masks</strong>: Surgical masks, N95 respirators when indicated</li>
<li><strong>Eye Protection</strong>: Safety glasses, goggles, or face shields</li>
<li><strong>Protective Clothing</strong>: Gowns, lab coats, or clinic jackets</li>
</ul>
<h3>Employer Responsibilities</h3>
<ol>
<li>Provide appropriate PPE at no cost to employees</li>
<li>Ensure proper fit and condition of PPE</li>
<li>Train employees on proper use, maintenance, and disposal</li>
<li>Replace damaged or worn PPE promptly</li>
</ol>
<h3>Employee Responsibilities</h3>
<ol>
<li>Wear PPE as required</li>
<li>Report damaged or defective PPE</li>
<li>Follow proper donning and doffing procedures</li>
</ol>`,
    },
    {
      track: "OSHA" as const,
      title: "Exposure Control Plan",
      version: "1.8",
      estMinutes: 45,
      contentMarkdown: `<h2>Exposure Control Plan</h2>
<p>An Exposure Control Plan (ECP) is a written document that outlines the steps an employer will take to eliminate or minimize occupational exposures to blood or OPIM.</p>
<h3>Required Elements</h3>
<ol>
<li><strong>Exposure Determination</strong>: List all job classifications where occupational exposure occurs</li>
<li><strong>Methods of Compliance</strong>: Universal precautions, engineering controls, work practice controls</li>
<li><strong>Hepatitis B Vaccination</strong>: Must be offered within 10 working days of assignment</li>
<li><strong>Post-Exposure Evaluation</strong>: Procedures following an exposure incident</li>
<li><strong>Communication of Hazards</strong>: Labels, signs, and training</li>
<li><strong>Recordkeeping</strong>: Medical records, training records, sharps injury log</li>
</ol>
<h3>Annual Review</h3>
<p>The ECP must be reviewed and updated at least annually to reflect changes in tasks, procedures, and technology.</p>`,
    },
  ];

  const createdModules: Record<string, string> = {};

  for (const mod of [...hipaaModules, ...oshaModules]) {
    const created = await storage.createModule({
      ...mod,
      moduleTrack: mod.track,
      source: "LIBRARY",
      status: "PUBLISHED",
      publishedAt: new Date(),
    });
    createdModules[mod.title] = created.id;
  }

  const quizData: Record<string, { prompt: string; options: string[]; correctIndex: number; explanation: string }[]> = {
    "Privacy Rule Fundamentals": [
      { prompt: "What does PHI stand for?", options: ["Protected Health Information", "Public Health Insurance", "Patient Health Identifier", "Private Healthcare Index"], correctIndex: 0, explanation: "PHI stands for Protected Health Information." },
      { prompt: "Which of the following is a covered entity under HIPAA?", options: ["A restaurant", "A health care provider", "A car dealership", "A school"], correctIndex: 1, explanation: "Health care providers who transmit information electronically are covered entities." },
      { prompt: "How long does a covered entity have to respond to a patient's access request?", options: ["15 days", "30 days", "60 days", "90 days"], correctIndex: 1, explanation: "The covered entity must act within 30 days." },
      { prompt: "PHI may be used without patient authorization for which purpose?", options: ["Marketing", "Treatment", "Research", "Fundraising"], correctIndex: 1, explanation: "Treatment, payment, and healthcare operations don't require authorization." },
      { prompt: "Who is a Business Associate under HIPAA?", options: ["Any employee", "A patient's family member", "A person performing functions involving PHI for a covered entity", "A government official"], correctIndex: 2, explanation: "Business associates perform functions involving PHI on behalf of covered entities." },
    ],
    "Security Rule Essentials": [
      { prompt: "What type of PHI does the Security Rule specifically protect?", options: ["Paper PHI", "Electronic PHI (ePHI)", "Verbal PHI", "All PHI"], correctIndex: 1, explanation: "The Security Rule specifically protects electronic PHI." },
      { prompt: "Which is NOT a type of safeguard required by the Security Rule?", options: ["Administrative", "Physical", "Financial", "Technical"], correctIndex: 2, explanation: "The three types are Administrative, Physical, and Technical." },
      { prompt: "What is an example of an administrative safeguard?", options: ["Lock on a server room", "Data encryption", "Security training for staff", "Firewall installation"], correctIndex: 2, explanation: "Workforce security training is an administrative safeguard." },
      { prompt: "What is required for access controls?", options: ["Unique user IDs", "Shared passwords", "No passwords", "Physical keys only"], correctIndex: 0, explanation: "Unique user identification is a required technical safeguard." },
      { prompt: "How often should a risk analysis be performed?", options: ["Once ever", "Only after a breach", "Regularly/periodically", "Every 5 years"], correctIndex: 2, explanation: "Risk analyses should be performed regularly." },
    ],
    "Breach Notification": [
      { prompt: "Within how many days must individuals be notified of a breach?", options: ["30 days", "60 days", "90 days", "120 days"], correctIndex: 1, explanation: "Individual notification must occur within 60 days." },
      { prompt: "Media notification is required when a breach affects how many individuals?", options: ["100+", "250+", "500+", "1000+"], correctIndex: 2, explanation: "Media notice is required for breaches affecting 500+ individuals in a state." },
      { prompt: "What is the first step in a breach investigation?", options: ["Notify the media", "Conduct a risk assessment", "Terminate the employee", "Delete the records"], correctIndex: 1, explanation: "A risk assessment must be conducted to determine if a breach occurred." },
      { prompt: "Which factor is considered in a breach risk assessment?", options: ["Cost of the breach", "Nature and extent of PHI involved", "Age of the patient", "Time of day"], correctIndex: 1, explanation: "The nature and extent of PHI is a key risk factor." },
      { prompt: "Breaches affecting fewer than 500 individuals must be reported to HHS:", options: ["Immediately", "Within 60 days", "Annually", "Never"], correctIndex: 2, explanation: "These are reported annually to HHS." },
    ],
    "Minimum Necessary Standard": [
      { prompt: "The Minimum Necessary Standard does NOT apply to:", options: ["Payment processing", "Healthcare operations", "Treatment disclosures", "Insurance claims"], correctIndex: 2, explanation: "Treatment disclosures are exempt from the minimum necessary standard." },
      { prompt: "What is the goal of the Minimum Necessary Standard?", options: ["Eliminate all PHI sharing", "Limit PHI to what's needed", "Encrypt all data", "Train all staff"], correctIndex: 1, explanation: "The goal is to limit PHI to the minimum necessary for the purpose." },
      { prompt: "Role-based access controls support which standard?", options: ["Breach notification", "Minimum necessary", "Business associate", "Privacy notice"], correctIndex: 1, explanation: "Role-based access helps implement the minimum necessary standard." },
      { prompt: "Who determines what constitutes minimum necessary?", options: ["The patient", "The covered entity", "HHS only", "State government"], correctIndex: 1, explanation: "The covered entity determines minimum necessary for routine disclosures." },
      { prompt: "The standard requires:", options: ["Reasonable efforts to limit PHI", "No sharing of PHI ever", "Patient consent for all uses", "Government approval"], correctIndex: 0, explanation: "Reasonable efforts to limit PHI are required." },
    ],
    "Patient Rights": [
      { prompt: "Patients have the right to request amendments within:", options: ["No time limit", "30 days", "As long as records exist", "1 year"], correctIndex: 2, explanation: "Patients can request amendments as long as the entity maintains the records." },
      { prompt: "A covered entity must respond to an amendment request within:", options: ["30 days", "60 days", "90 days", "120 days"], correctIndex: 1, explanation: "The entity has 60 days to respond." },
      { prompt: "The right to an accounting of disclosures covers the prior:", options: ["1 year", "3 years", "6 years", "10 years"], correctIndex: 2, explanation: "Patients can request accounting for the prior six years." },
      { prompt: "Can a patient restrict disclosures to their health plan?", options: ["Never", "Yes, if they pay in full", "Only with court order", "Only for mental health"], correctIndex: 1, explanation: "Patients can restrict disclosures if they pay out of pocket in full." },
      { prompt: "Confidential communications means:", options: ["All communications are encrypted", "Patients can choose how to be contacted", "Only letters are used", "No phone calls"], correctIndex: 1, explanation: "Patients can request alternative means or locations for communications." },
    ],
    "Bloodborne Pathogens": [
      { prompt: "Which is a bloodborne pathogen?", options: ["Influenza", "HIV", "Tuberculosis", "Measles"], correctIndex: 1, explanation: "HIV is a bloodborne pathogen." },
      { prompt: "Universal Precautions means:", options: ["Only wearing gloves", "Treating all blood as infectious", "Avoiding all patient contact", "Using antibiotics"], correctIndex: 1, explanation: "Universal Precautions treats all blood/body fluids as potentially infectious." },
      { prompt: "Hepatitis B vaccination must be offered within:", options: ["24 hours", "10 working days", "30 days", "90 days"], correctIndex: 1, explanation: "HBV vaccination must be offered within 10 working days of assignment." },
      { prompt: "The Exposure Control Plan must be reviewed:", options: ["Monthly", "Quarterly", "Annually", "Every 5 years"], correctIndex: 2, explanation: "The ECP must be reviewed and updated at least annually." },
      { prompt: "Who is responsible for providing PPE?", options: ["The employee", "The employer", "OSHA", "Insurance company"], correctIndex: 1, explanation: "Employers must provide PPE at no cost to employees." },
      { prompt: "What is OPIM?", options: ["Office Protocol for Infection Management", "Other Potentially Infectious Materials", "Occupational Prevention of Infectious Microbes", "Oral Pathogen Identification Method"], correctIndex: 1, explanation: "OPIM stands for Other Potentially Infectious Materials." },
    ],
    "Hazard Communication (GHS)": [
      { prompt: "SDS stands for:", options: ["Standard Data Sheet", "Safety Data Sheet", "Security Document System", "Standard Delivery System"], correctIndex: 1, explanation: "SDS stands for Safety Data Sheet." },
      { prompt: "How many sections does a GHS-compliant SDS have?", options: ["8", "12", "16", "20"], correctIndex: 2, explanation: "A GHS-compliant SDS has 16 sections." },
      { prompt: "Which is a GHS signal word?", options: ["Caution", "Warning", "Notice", "Alert"], correctIndex: 1, explanation: "GHS signal words are Danger and Warning." },
      { prompt: "When must HazCom training occur?", options: ["After an incident", "Before initial exposure", "Annually only", "Upon termination"], correctIndex: 1, explanation: "Training must occur before initial exposure to hazardous chemicals." },
      { prompt: "Who must maintain SDSs?", options: ["The chemical manufacturer only", "OSHA", "The employer", "The employee"], correctIndex: 2, explanation: "Employers must maintain SDSs for every hazardous chemical in the workplace." },
    ],
    "Personal Protective Equipment (PPE)": [
      { prompt: "Who pays for required PPE?", options: ["The employee", "The employer", "Insurance", "OSHA"], correctIndex: 1, explanation: "Employers must provide PPE at no cost to employees." },
      { prompt: "When should PPE be replaced?", options: ["Never", "When damaged or worn", "Only annually", "Every shift"], correctIndex: 1, explanation: "PPE must be replaced when damaged or worn." },
      { prompt: "Heavy-duty utility gloves are used for:", options: ["Patient examination", "Cleaning instruments", "Greeting patients", "Filing paperwork"], correctIndex: 1, explanation: "Utility gloves are used for instrument cleaning and surface disinfection." },
      { prompt: "N95 respirators protect against:", options: ["Chemical splashes", "Airborne particles", "Radiation", "Noise"], correctIndex: 1, explanation: "N95 respirators filter airborne particles." },
      { prompt: "Proper PPE donning order is:", options: ["Gloves first", "Mask first then gloves", "Gown, mask, eye protection, gloves", "Any order"], correctIndex: 2, explanation: "Proper order: gown, mask, eye protection, then gloves." },
    ],
    "Exposure Control Plan": [
      { prompt: "An ECP must include:", options: ["Only training records", "Exposure determination by job classification", "Employee salaries", "Patient records"], correctIndex: 1, explanation: "Exposure determination by job classification is a required element." },
      { prompt: "Engineering controls include:", options: ["Work practice policies", "Sharps disposal containers", "Training programs", "Written procedures"], correctIndex: 1, explanation: "Sharps disposal containers are an engineering control." },
      { prompt: "The sharps injury log must include:", options: ["Employee salary", "Type of device involved", "Patient name", "Insurance information"], correctIndex: 1, explanation: "The log must include the type and brand of device involved." },
      { prompt: "Medical records must be maintained for:", options: ["5 years", "Duration of employment + 30 years", "10 years", "Indefinitely"], correctIndex: 1, explanation: "Records must be kept for duration of employment plus 30 years." },
      { prompt: "Post-exposure evaluation must be offered:", options: ["Within 24 hours", "At the next appointment", "Immediately", "Within a week"], correctIndex: 2, explanation: "Post-exposure evaluation must be offered immediately following an incident." },
    ],
  };

  for (const [moduleTitle, questions] of Object.entries(quizData)) {
    const moduleId = createdModules[moduleTitle];
    if (!moduleId) continue;
    for (const q of questions) {
      await storage.createQuizQuestion({
        moduleTemplateId: moduleId,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      });
    }
  }

  const customModule = await storage.createModule({
    track: "HIPAA" as const,
    moduleTrack: "CUSTOM",
    source: "CUSTOM",
    status: "DRAFT",
    orgId: org.id,
    createdByUserId: owner.id,
    title: "Office Emergency Procedures",
    version: "1.0",
    estMinutes: 20,
    contentMarkdown: `<h2>Office Emergency Procedures</h2>
<p>This custom training module covers emergency procedures specific to our dental practice.</p>
<h3>Fire Safety</h3>
<ul>
<li>Know the location of all fire exits</li>
<li>Know how to use fire extinguishers</li>
<li>Follow the evacuation route posted in each operatory</li>
</ul>
<h3>Medical Emergencies</h3>
<ul>
<li>Know the location of the AED and emergency kit</li>
<li>Call 911 immediately for life-threatening emergencies</li>
<li>Document all incidents in the office incident log</li>
</ul>
<h3>Severe Weather</h3>
<ul>
<li>Move patients to interior rooms away from windows</li>
<li>Monitor weather alerts via the office notification system</li>
<li>Follow the shelter-in-place procedure for tornado warnings</li>
</ul>`,
  });

  const customQuizQuestions = [
    { prompt: "Where should you move patients during a tornado warning?", options: ["Outside the building", "Near windows for visibility", "Interior rooms away from windows", "The parking lot"], correctIndex: 2, explanation: "Patients should be moved to interior rooms away from windows." },
    { prompt: "What is the first step in a life-threatening medical emergency?", options: ["Document in the incident log", "Call 911", "Notify the office manager", "Administer medication"], correctIndex: 1, explanation: "Call 911 immediately for life-threatening emergencies." },
    { prompt: "What should you know about fire extinguishers?", options: ["They are decorative only", "How to use them", "They refill automatically", "Only managers can use them"], correctIndex: 1, explanation: "All staff should know how to use fire extinguishers." },
    { prompt: "Where is the evacuation route posted?", options: ["On the website only", "In each operatory", "Only at the front desk", "In the break room only"], correctIndex: 1, explanation: "Evacuation routes are posted in each operatory." },
    { prompt: "What must be documented after an incident?", options: ["Nothing is required", "Only serious injuries", "All incidents in the office incident log", "Only workers' compensation claims"], correctIndex: 2, explanation: "All incidents must be documented in the office incident log." },
  ];

  for (const q of customQuizQuestions) {
    await storage.createQuizQuestion({
      moduleTemplateId: customModule.id,
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    });
  }

  const allUsers = [owner, admin, compOfficer, staff1, staff2, staff3];
  const moduleIds = Object.values(createdModules);

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
  const sevenDaysFromNow = new Date();
  sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
  const thirtyDaysFromNow = new Date();
  thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
  const fiveDaysFromNow = new Date();
  fiveDaysFromNow.setDate(fiveDaysFromNow.getDate() + 5);

  const privacyModuleId = createdModules["Privacy Rule Fundamentals"];
  const securityModuleId = createdModules["Security Rule Essentials"];
  const bbpModuleId = createdModules["Bloodborne Pathogens"];
  const ppeModuleId = createdModules["Personal Protective Equipment (PPE)"];

  const a1 = await storage.createAssignment({ orgId: org.id, userId: owner.id, moduleTemplateId: privacyModuleId, dueDate: thirtyDaysAgo, status: "COMPLETED" });
  const a2 = await storage.createAssignment({ orgId: org.id, userId: owner.id, moduleTemplateId: bbpModuleId, dueDate: fourteenDaysAgo, status: "COMPLETED" });
  const a3 = await storage.createAssignment({ orgId: org.id, userId: admin.id, moduleTemplateId: privacyModuleId, dueDate: thirtyDaysAgo, status: "COMPLETED" });
  const a4 = await storage.createAssignment({ orgId: org.id, userId: staff1.id, moduleTemplateId: privacyModuleId, dueDate: sevenDaysFromNow, status: "IN_PROGRESS" });
  const a5 = await storage.createAssignment({ orgId: org.id, userId: staff1.id, moduleTemplateId: bbpModuleId, dueDate: fiveDaysFromNow, status: "NOT_STARTED" });
  const a6 = await storage.createAssignment({ orgId: org.id, userId: staff2.id, moduleTemplateId: privacyModuleId, dueDate: fourteenDaysAgo, status: "OVERDUE" });
  const a7 = await storage.createAssignment({ orgId: org.id, userId: staff2.id, moduleTemplateId: securityModuleId, dueDate: sevenDaysFromNow, status: "NOT_STARTED" });
  const a8 = await storage.createAssignment({ orgId: org.id, userId: staff3.id, moduleTemplateId: ppeModuleId, dueDate: thirtyDaysFromNow, status: "NOT_STARTED" });
  const a9 = await storage.createAssignment({ orgId: org.id, userId: compOfficer.id, moduleTemplateId: securityModuleId, dueDate: fourteenDaysAgo, status: "COMPLETED" });

  await storage.createQuizAttempt({ assignmentId: a1.id, userId: owner.id, completedAt: new Date(thirtyDaysAgo.getTime() - 86400000), score: 100, passed: true, answers: [] });
  await storage.createQuizAttempt({ assignmentId: a2.id, userId: owner.id, completedAt: new Date(fourteenDaysAgo.getTime() - 86400000), score: 80, passed: true, answers: [] });
  await storage.createQuizAttempt({ assignmentId: a3.id, userId: admin.id, completedAt: new Date(thirtyDaysAgo.getTime() - 86400000), score: 90, passed: true, answers: [] });
  await storage.createQuizAttempt({ assignmentId: a9.id, userId: compOfficer.id, completedAt: new Date(fourteenDaysAgo.getTime() - 86400000), score: 95, passed: true, answers: [] });

  const certNum = () => `P4-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
  await storage.createCertificate({ orgId: org.id, userId: owner.id, moduleTemplateId: privacyModuleId, assignmentId: a1.id, certificateNumber: certNum() });
  await storage.createCertificate({ orgId: org.id, userId: owner.id, moduleTemplateId: bbpModuleId, assignmentId: a2.id, certificateNumber: certNum() });
  await storage.createCertificate({ orgId: org.id, userId: admin.id, moduleTemplateId: privacyModuleId, assignmentId: a3.id, certificateNumber: certNum() });
  await storage.createCertificate({ orgId: org.id, userId: compOfficer.id, moduleTemplateId: securityModuleId, assignmentId: a9.id, certificateNumber: certNum() });

  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "USER_LOGIN", metadata: { email: owner.email } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "STAFF_INVITED", metadata: { name: staff1.name, email: staff1.email } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "ASSIGNMENT_CREATED", metadata: { module: "Privacy Rule Fundamentals", assignedTo: staff1.name } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: owner.id, type: "CERTIFICATE_GENERATED", metadata: { module: "Privacy Rule Fundamentals", user: owner.name } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: admin.id, type: "USER_LOGIN", metadata: { email: admin.email } });
  await storage.createAuditEvent({ orgId: org.id, actorUserId: admin.id, type: "CERTIFICATE_GENERATED", metadata: { module: "Privacy Rule Fundamentals", user: admin.name } });

  console.log("Seed data created successfully!");
}
