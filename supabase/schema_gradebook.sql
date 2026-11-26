-- 📌 Schema สำหรับระบบสมุดบันทึกคะแนนและตัดเกรด (Smart Gradebook & ปพ.5)
-- รันโค้ดนี้ใน Supabase SQL Editor

-- 1. ตารางชิ้นงาน / การบ้าน / สอบย่อย (assignments)
CREATE TABLE IF NOT EXISTS public.assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'homework', -- 'homework', 'quiz', 'project', 'midterm', 'final', 'behavior'
    max_score NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
    weight NUMERIC(5, 2) NOT NULL DEFAULT 10.00, -- สัดส่วนน้ำหนัก %
    term VARCHAR(10) NOT NULL DEFAULT '1',
    academic_year VARCHAR(10) NOT NULL DEFAULT '2567',
    due_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. ตารางคะแนนนักเรียนรายชิ้นงาน (student_scores)
CREATE TABLE IF NOT EXISTS public.student_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    score NUMERIC(5, 2) DEFAULT 0,
    status VARCHAR(20) DEFAULT 'submitted', -- 'submitted', 'missing', 'late', 'excused'
    notes TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(assignment_id, student_id)
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_scores ENABLE ROW LEVEL SECURITY;

-- RLS Policies (Allow all for authenticated users)
CREATE POLICY "Allow authenticated read assignments" ON public.assignments
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated insert/update/delete assignments" ON public.assignments
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated read student_scores" ON public.student_scores
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated insert/update/delete student_scores" ON public.student_scores
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
