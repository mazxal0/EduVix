export type Student = {
  id: string
  tutor_id: string
  name: string
  subject: string
  phone: string
  telegram_user_id: number | null
  balance_lessons: number
  lesson_price: number
  created_at: string
}
export type Lesson = {
  id: string
  tutor_id: string
  student_id: string
  title: string
  start_time: string
  duration_minutes: number
  external_video_link: string
  status: 'scheduled' | 'completed' | 'cancelled'
}
export type Homework = {
  id: string
  tutor_id: string
  lesson_id: string
  student_id: string
  status: 'pending' | 'submitted' | 'reviewed' | 'rejected'
  grade: number | null
  teacher_comment: string
  created_at: string
  attachments: { id: string; storage_url: string }[]
}
export type Payment = {
  id: string
  tutor_id: string
  student_id: string
  lesson_count: number
  amount: number
  created_at: string
}
export type Tutor = { id: string; name: string; email: string; timezone: string }
export type Snapshot = {
  tutor: Tutor
  students: Student[]
  lessons: Lesson[]
  homeworks: Homework[]
  payments: Payment[]
}
export type StudentInput = Pick<Student, 'name' | 'subject' | 'phone' | 'lesson_price'>
export type LessonInput = Pick<
  Lesson,
  'student_id' | 'title' | 'start_time' | 'duration_minutes' | 'external_video_link'
>
export type ReviewInput = {
  id: string
  status: 'reviewed' | 'rejected'
  grade: number | null
  comment: string
}
export interface Repository {
  load(): Promise<Snapshot>
  addStudent(input: StudentInput): Promise<void>
  scheduleLesson(input: LessonInput): Promise<void>
  completeLesson(id: string): Promise<void>
  cancelLesson(id: string): Promise<void>
  addCredits(id: string, count: number, operationId: string): Promise<void>
  createInvite(id: string): Promise<string>
  reviewHomework(input: ReviewInput): Promise<void>
}
