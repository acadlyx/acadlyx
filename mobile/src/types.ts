export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface AuthUser {
  id: string;
  institutionId: string | null;
  email: string;
  idNumber: string;
  firstName: string;
  lastName: string;
  roles: string[];
  permissions: string[];
  tenantFeatures?: string[];
}

export interface LoginResult {
  mfaRequired: boolean;
  challengeToken?: string;
  expiresAt?: string;
  user?: AuthUser;
  tokens?: AuthTokens;
}

export interface StudentDashboardData {
  student: {
    firstName: string;
    lastName: string;
    email?: string;
    rollNumber?: string | null;
  };
  attendancePercentage: number;
  todaysClasses: Array<{
    time: string;
    courseCode: string;
    courseName: string;
    location: string;
  }>;
  assignments: Array<{
    id: string;
    courseCode: string;
    title: string;
    dueLabel: string;
    status: string;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    postedLabel: string;
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    date: string;
    whenLabel: string;
  }>;
  academicHealth: {
    attendance?: number;
    assignments?: number;
    internalMarks?: number;
    engagement?: number;
    academicHealth?: number;
  };
  academicRisk?: string;
  recommendations?: string[];
}

export interface StudentTimetableEntry {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string | null;
  course: { code: string; name: string };
  faculty: string | null;
}

export interface StudentPortalData {
  student: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    profile: {
      admissionNumber: string;
      dateOfBirth: string | null;
      gender: string | null;
      address: string | null;
      city: string | null;
      state: string | null;
      guardianName: string | null;
      guardianPhone: string | null;
      status: string;
    } | null;
  };
  enrollment: {
    id: string;
    program: { id: string; name: string; code: string; level?: string | null };
    academicYear: { id: string; name: string; isCurrent: boolean };
    section: {
      id: string;
      name: string;
      semester: { id: string; name: string; number: number };
    } | null;
  } | null;
  attendance: {
    total: number;
    present: number;
    absent: number;
    late: number;
    percentage: number;
    subjects: Array<{
      courseId: string;
      code: string;
      name: string;
      total: number;
      present: number;
      absent: number;
      late: number;
      percentage: number;
    }>;
  };
  marks: Array<{
    courseOfferingId: string;
    course: { id: string; code: string; name: string; credits: number };
    components: Array<{
      id: string;
      component: string;
      marksObtained: number;
      maxMarks: number;
      percentage: number;
    }>;
    totalObtained: number;
    totalMax: number;
    percentage: number;
  }>;
  assignments: Array<{
    id: string;
    title: string;
    description: string | null;
    dueDate: string;
    maxMarks: number;
    status: string;
    overdue: boolean;
    submission: {
      id: string;
      status: string;
      submittedAt: string;
      marksAwarded: number | null;
      feedback: string | null;
    } | null;
    course: { code: string; name: string };
  }>;
  fees: Array<{
    id: string;
    title: string;
    amount: number;
    paid: number;
    balance: number;
    dueDate: string | null;
    status: string;
    payments: Array<{
      id: string;
      amount: number;
      reference: string | null;
      paidAt: string;
    }>;
  }>;
  exams: Array<{
    id: string;
    title: string;
    examDate: string;
    maxMarks: number;
    course: { id: string; code: string; name: string };
    result: {
      id: string;
      marks: number;
      remarks: string | null;
      createdAt: string;
      updatedAt: string;
    } | null;
  }>;
  documents: Array<{
    id: string;
    title: string;
    url: string;
    type: string;
    createdAt: string;
  }>;
  notifications: {
    items: Array<{
      id: string;
      title: string;
      body: string;
      readAt: string | null;
      actionUrl: string | null;
      priority?: string;
      createdAt: string;
    }>;
    unread: number;
  };
  courseOfferings: Array<{
    id: string;
    courseId: string;
    course: {
      id: string;
      code: string;
      name: string;
      credits: number;
      department: { id: string; name: string; code: string } | null;
    };
    faculty: { id: string; firstName: string; lastName: string } | null;
  }>;
}