package main

import "testing"

func TestGrade(t *testing.T) {
	tasks := []task{{Answer: "0,50", Points: 2}, {Answer: "−12", Points: 3}, {Answer: "нет", Points: 1}, {Answer: "9007199254740993", Points: 1}}
	score, total, marks := grade(tasks, []string{".5", "-12", " НЕТ ", "9007199254740992"})
	if score != 6 || total != 7 || !marks[0] || !marks[1] || !marks[2] || marks[3] {
		t.Fatalf("unexpected grade: %d/%d %v", score, total, marks)
	}
}
func TestEmptyAnswer(t *testing.T) {
	if equalAnswer(" ", "0") {
		t.Fatal("empty answer matched zero")
	}
	if equalAnswer("", "") {
		t.Fatal("empty answer matched empty reference")
	}
}

func TestAnswerFormats(t *testing.T) {
	tasks := []task{
		{Format: "short", Answer: "0,5\nодна вторая", Points: 1},
		{Format: "sequence", Answer: "2; -3; 0,25\n4; 5; 6", Points: 2},
		{Format: "extended", Answer: "доказательство", Points: 3},
	}
	score, total, marks := grade(tasks, []string{"ОДНА ВТОРАЯ", "2; −3; .25", "доказательство"})
	if score != 3 || total != 6 || !marks[0] || !marks[1] || marks[2] {
		t.Fatalf("unexpected grade %d/%d: %v", score, total, marks)
	}
	if matches(tasks[1], "-3; 2; .25") || matches(tasks[1], "2; -3") {
		t.Fatal("sequence ignored order or length")
	}
}
