export interface PolicyRequirement {
  key: string;
  title: string;
  framework: "HIPAA" | "OSHA";
  severityWeight: number;
  required: boolean;
  description: string;
  remediationSteps: string[];
  suggestedTemplateCategory: string | null;
}

export const MINIMUM_REQUIRED_POLICIES: PolicyRequirement[] = [
  {
    key: "HIPAA_PRIVACY",
    title: "HIPAA Privacy Policy",
    framework: "HIPAA",
    severityWeight: 20,
    required: true,
    description: "Establishes how your practice protects patient health information under the HIPAA Privacy Rule.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the HIPAA Privacy Policy template or create a new policy",
      "Customize for your practice",
      "Publish the policy",
      "Assign acknowledgements to Entire Office",
    ],
    suggestedTemplateCategory: "HIPAA_PRIVACY",
  },
  {
    key: "HIPAA_SECURITY",
    title: "HIPAA Security Policy",
    framework: "HIPAA",
    severityWeight: 20,
    required: true,
    description: "Documents administrative, physical, and technical safeguards required by the HIPAA Security Rule.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the HIPAA Security Policy template or create a new policy",
      "Customize for your practice",
      "Publish the policy",
      "Assign acknowledgements to Entire Office",
    ],
    suggestedTemplateCategory: "HIPAA_SECURITY",
  },
  {
    key: "WORKFORCE_SECURITY",
    title: "Workforce Security & Access Control Policy",
    framework: "HIPAA",
    severityWeight: 15,
    required: true,
    description: "Defines who has access to PHI and electronic systems, and how access is granted, modified, and revoked.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the Workforce Security & Access Control template or create a new policy",
      "Customize access control procedures for your practice",
      "Publish and assign to all staff",
    ],
    suggestedTemplateCategory: "WORKFORCE_SECURITY",
  },
  {
    key: "INCIDENT_RESPONSE",
    title: "Incident Response / Breach Notification Policy",
    framework: "HIPAA",
    severityWeight: 20,
    required: true,
    description: "Outlines procedures for identifying, reporting, and responding to security incidents and breaches.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the Incident Response template or create a new policy",
      "Customize breach notification timelines and contacts",
      "Publish and assign to all staff",
    ],
    suggestedTemplateCategory: "INCIDENT_RESPONSE",
  },
  {
    key: "SANCTIONS",
    title: "Sanctions Policy",
    framework: "HIPAA",
    severityWeight: 10,
    required: true,
    description: "Documents disciplinary measures for workforce members who violate HIPAA policies.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the Sanctions Policy template or create a new policy",
      "Customize sanctions schedule for your practice",
      "Publish and assign to all staff",
    ],
    suggestedTemplateCategory: "SANCTIONS",
  },
  {
    key: "DATA_BACKUP_DR",
    title: "Data Backup & Disaster Recovery Policy",
    framework: "HIPAA",
    severityWeight: 15,
    required: true,
    description: "Documents how electronic PHI is backed up and can be recovered in case of an emergency.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the Data Backup & Disaster Recovery template or create a new policy",
      "Customize backup frequency, storage, and recovery procedures",
      "Publish and assign to relevant staff",
    ],
    suggestedTemplateCategory: "DATA_BACKUP_DR",
  },
  {
    key: "BAA_PROCESS",
    title: "Business Associate (BAA) Process Policy",
    framework: "HIPAA",
    severityWeight: 15,
    required: true,
    description: "Defines how your practice identifies vendors who handle PHI and ensures BAAs are in place.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the Business Associate (BAA) Process template or create a new policy",
      "Customize vendor review and BAA execution process",
      "Publish and assign to office administrators",
    ],
    suggestedTemplateCategory: "BAA_PROCESS",
  },
  {
    key: "OSHA_EXPOSURE_CONTROL",
    title: "Exposure Control Plan (Bloodborne Pathogens)",
    framework: "OSHA",
    severityWeight: 25,
    required: true,
    description: "MANDATORY: Required by OSHA for any workplace with occupational exposure to bloodborne pathogens.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the Exposure Control Plan template or create your own",
      "This is a MANDATORY OSHA requirement \u2014 prioritize this first",
      "Customize exposure determination and post-exposure procedures",
      "Publish and assign to all clinical staff",
    ],
    suggestedTemplateCategory: "OSHA_EXPOSURE_CONTROL",
  },
  {
    key: "OSHA_HAZCOM",
    title: "Hazard Communication Program",
    framework: "OSHA",
    severityWeight: 15,
    required: true,
    description: "Documents how your practice communicates chemical hazards and maintains Safety Data Sheets.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the Hazard Communication template or create your own",
      "Ensure SDS sheets are accessible and referenced",
      "Publish and assign to all staff",
    ],
    suggestedTemplateCategory: "OSHA_HAZCOM",
  },
  {
    key: "OSHA_INFECTION_CONTROL",
    title: "Infection Control / PPE Policy",
    framework: "OSHA",
    severityWeight: 15,
    required: true,
    description: "Establishes infection prevention procedures and PPE requirements for your practice.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the Infection Control template or create your own",
      "Customize PPE requirements for your procedures",
      "Publish and assign to all clinical staff",
    ],
    suggestedTemplateCategory: "OSHA_INFECTION_CONTROL",
  },
  {
    key: "OSHA_TRAINING",
    title: "OSHA Training Policy",
    framework: "OSHA",
    severityWeight: 10,
    required: true,
    description: "Documents your practice's OSHA training program, frequency, and recordkeeping requirements.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the OSHA Training Policy template or create a new policy",
      "Customize training frequency and recordkeeping procedures",
      "Publish and assign to all staff",
    ],
    suggestedTemplateCategory: "OSHA_TRAINING",
  },
  {
    key: "EMERGENCY_ACTION_PLAN",
    title: "Emergency Action Plan",
    framework: "OSHA",
    severityWeight: 10,
    required: true,
    description: "Documents emergency evacuation procedures, assembly points, and emergency contacts.",
    remediationSteps: [
      "Go to Compliance Tracker \u2192 Policies tab",
      "Import the Emergency Action Plan template or create a new policy",
      "Customize evacuation routes, assembly points, and emergency contacts",
      "Publish and assign to all staff",
    ],
    suggestedTemplateCategory: "EMERGENCY_ACTION_PLAN",
  },
];

export const RISK_SCORE_WEIGHTS = {
  TRAINING: 0.35,
  TASKS: 0.20,
  POLICIES_PRESENT: 0.25,
  ACK_COVERAGE: 0.20,
};

export interface MissingPolicyResult {
  requiredPoliciesTotal: number;
  requiredPoliciesSatisfiedCount: number;
  missingPolicies: PolicyRequirement[];
  satisfiedPolicies: (PolicyRequirement & { documentId?: string; documentTitle?: string })[];
  missingHipaaCount: number;
  missingOshaCount: number;
  policiesCoveragePercent: number;
  exposureControlMissing: boolean;
}
