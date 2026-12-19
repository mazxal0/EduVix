package main

import (
	"encoding/json"
	"fmt"
	"math"
	"math/bits"
	"regexp"
	"strconv"
	"strings"
	"testing"
)

type demoEntry struct {
	Key string
	task
}

func TestDemoBankAnswers(t *testing.T) {
	var entries []demoEntry
	if err := json.Unmarshal([]byte(demoTasksJSON), &entries); err != nil {
		t.Fatal(err)
	}
	if len(entries) != 60 {
		t.Fatalf("want 60 tasks, got %d", len(entries))
	}
	expected := map[string]string{}
	number := func(key string, value float64) { expected[key] = strconv.FormatFloat(value, 'f', -1, 64) }
	number("cs-01", 4+2+3)
	truth := 0
	for x := 0; x < 2; x++ {
		for y := 0; y < 2; y++ {
			for z := 0; z < 2; z++ {
				if x == 0 && y == 0 && z == 1 {
					truth++
				}
			}
		}
	}
	number("cs-02", float64(truth))
	ages := []int{17, 18, 19, 20, 16}
	cities := []string{"Казань", "Казань", "Омск", "Казань", "Казань"}
	count := 0
	for i, age := range ages {
		if cities[i] == "Казань" && age >= 18 {
			count++
		}
	}
	number("cs-03", float64(count))
	for _, candidate := range []string{"0", "1", "00", "01", "10", "11"} {
		valid := true
		for _, word := range []string{"0", "10"} {
			if strings.HasPrefix(candidate, word) || strings.HasPrefix(word, candidate) {
				valid = false
			}
		}
		if valid {
			expected["cs-04"] = candidate
			break
		}
	}
	number("cs-05", 13*2)
	number("cs-06", (6-1)*(4-1))
	number("cs-07", 128*64*4/8)
	number("cs-08", 4*3*2)
	triangles := [][3]int{{3, 4, 5}, {1, 2, 3}, {5, 5, 8}, {2, 6, 9}, {7, 8, 10}}
	count = 0
	for _, v := range triangles {
		if v[0]+v[1] > v[2] {
			count++
		}
	}
	number("cs-09", float64(count))
	words := regexp.MustCompile("[ ,.!]+").Split("кот котёнок кот, скот кот.", -1)
	count = 0
	for _, word := range words {
		if word == "кот" {
			count++
		}
	}
	number("cs-10", float64(count))
	number("cs-11", math.Ceil(12*5.0/8)*80)
	value := "1111111111"
	for strings.Contains(value, "111") {
		value = strings.Replace(value, "111", "2", 1)
	}
	sum := 0
	for _, v := range value {
		sum += int(v - '0')
	}
	number("cs-12", float64(sum))
	number("cs-13", math.Pow(2, 4)-2)
	number("cs-14", float64(bits.OnesCount(1<<10-1)))
	for a := 0; a <= 101; a++ {
		ok := true
		for x := 0; x <= 100; x++ {
			if x < 20 && x >= a {
				ok = false
			}
		}
		if ok {
			number("cs-15", float64(a))
			break
		}
	}
	sum = 0
	for i := 1; i <= 6; i++ {
		sum += i
	}
	number("cs-16", float64(sum))
	seq := []int{4, 7, 2, 9, 5, 6}
	count, best := 0, 0
	for i := 1; i < len(seq); i++ {
		sum = seq[i-1] + seq[i]
		if sum%2 != 0 {
			count++
			if sum > best {
				best = sum
			}
		}
	}
	expected["cs-17"] = fmt.Sprintf("%d;%d", count, best)
	grid := [][]int{{1, 2, 3}, {4, 5, 6}, {7, 8, 9}}
	dp := [3][3]int{}
	for i := 0; i < 3; i++ {
		for j := 0; j < 3; j++ {
			before := 0
			if i > 0 {
				before = dp[i-1][j]
			}
			if j > 0 && dp[i][j-1] > before {
				before = dp[i][j-1]
			}
			dp[i][j] = before + grid[i][j]
		}
	}
	number("cs-18", float64(dp[2][2]))
	for n := 1; n < 20; n++ {
		if n+1 >= 20 || n*2 >= 20 {
			number("cs-19", float64(n))
			break
		}
	}
	for n := 1; n < 8; n++ {
		if n+1 >= 8 && n+2 >= 8 {
			number("cs-20", float64(n))
			break
		}
	}
	win := [10]bool{}
	for n := 9; n >= 1; n-- {
		for _, step := range []int{1, 2} {
			if n+step >= 10 || !win[n+step] {
				win[n] = true
			}
		}
	}
	for n := 1; n < 10; n++ {
		if win[n] {
			number("cs-21", float64(n))
			break
		}
	}
	number("cs-22", 3+math.Max(4, 2)+5)
	programs := [6]int{}
	programs[1] = 1
	for n := 1; n < 5; n++ {
		if n+1 <= 5 {
			programs[n+1] += programs[n]
		}
		if n*2 <= 5 {
			programs[n*2] += programs[n]
		}
	}
	number("cs-23", float64(programs[5]))
	longest, run := 0, 0
	for _, c := range "ABBAAAABBAAA" {
		if c == 'A' {
			run++
		} else {
			run = 0
		}
		if run > longest {
			longest = run
		}
	}
	number("cs-24", float64(longest))
	count, sum = 0, 0
	for n := 1; n <= 72; n++ {
		if 72%n == 0 {
			count++
			sum += n
		}
	}
	expected["cs-25"] = fmt.Sprintf("%d;%d", count, sum)
	sizes := []int{4, 7, 2, 9, 5}
	bestCount, bestSum := 0, 0
	for mask := 1; mask < 1<<len(sizes); mask++ {
		count, sum = 0, 0
		for i, v := range sizes {
			if mask&(1<<i) != 0 {
				count++
				sum += v
			}
		}
		if sum <= 15 && (count > bestCount || count == bestCount && sum > bestSum) {
			bestCount, bestSum = count, sum
		}
	}
	expected["cs-26"] = fmt.Sprintf("%d;%d", bestCount, bestSum)
	seq = []int{2, -5, 6, -1, 4, -3}
	best = seq[0]
	for i := range seq {
		sum = 0
		for j := i; j < len(seq); j++ {
			sum += seq[j]
			if sum > best {
				best = sum
			}
		}
	}
	number("cs-27", float64(best))
	converted := 1*16 + 2*4 + 3
	expected["cs-28"] = fmt.Sprintf("%d;%b", converted, converted)
	count = 0
	for a := 0; a < 4; a++ {
		for b := 0; b < 4; b++ {
			for c := 0; c < 4; c++ {
				for d := 0; d < 4; d++ {
					zeros := 0
					for _, v := range []int{a, b, c, d} {
						if v == 0 {
							zeros++
						}
					}
					if zeros == 1 {
						count++
					}
				}
			}
		}
	}
	number("cs-29", float64(count))
	fib := [8]int{}
	fib[1] = 1
	fib[2] = 2
	for i := 3; i <= 7; i++ {
		fib[i] = fib[i-1] + fib[i-2]
	}
	number("cs-30", float64(fib[7]))
	number("math-01", 6*8/2)
	number("math-02", 80/2)
	number("math-03", 2*1-1*4+3*0)
	number("math-04", math.Sqrt(3*3+4*4+12*12))
	number("math-05", 3*3*4)
	number("math-06", 18*5/3)
	number("math-07", 7.0/25)
	outcomes := 0
	for a := 1; a <= 6; a++ {
		for b := 1; b <= 6; b++ {
			if a+b == 9 {
				outcomes++
			}
		}
	}
	expected["math-08"] = fmt.Sprintf("%.3f", float64(outcomes)/36)
	number("math-09", 1-math.Pow(.2, 2))
	number("math-10", 3.0/5*2/4)
	number("math-11", math.Log2(32)-1)
	number("math-12", math.Pow(3, 2)+2)
	number("math-13", math.Sqrt(50.0/2)+9)
	number("math-14", 2*3.0/5*4/5)
	number("math-15", 3*2*2-4)
	number("math-16", 2*1+3)
	number("math-17", math.Sqrt(2*5*40))
	number("math-18", 10000*1.1*1.1)
	expected["math-18"] = fmt.Sprintf("%.0f", 10000*1.1*1.1)
	number("math-19", 1/(1.0/6+1.0/3))
	number("math-20", 180/(20+25))
	number("math-21", ((7-3)/(3-1))*5+1)
	number("math-22", 3*3-6*3+5)
	number("math-23", 2*2-4*2+7)
	number("math-24", 3*1.5-1.5*1.5)
	counts := map[string]int{}
	seen := map[string]bool{}
	for _, entry := range entries {
		if seen[entry.Key] {
			t.Fatalf("duplicate %s", entry.Key)
		}
		seen[entry.Key] = true
		counts[entry.Subject]++
		if entry.Topic == "" || entry.Solution == "" || entry.Estimate < 1 || entry.Points < 1 || !validFormat(entry.Format) {
			t.Fatalf("incomplete %s", entry.Key)
		}
		if entry.Format == "extended" {
			if entry.Subject != "math" || entry.Points < 2 {
				t.Fatalf("invalid rubric %s", entry.Key)
			}
			continue
		}
		answer, ok := expected[entry.Key]
		if !ok {
			t.Fatalf("no independent check for %s", entry.Key)
		}
		if !matches(entry.task, answer) {
			t.Errorf("%s: bank=%q computed=%q", entry.Key, entry.Answer, answer)
		}
	}
	if counts["cs"] != 30 || counts["math"] != 30 {
		t.Fatalf("wrong split %v", counts)
	}
	if matches(task{Comparison: "exact", Answer: "11"}, "011") {
		t.Fatal("exact code accepted a leading zero")
	}
}
