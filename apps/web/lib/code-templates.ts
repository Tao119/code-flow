import type { SupportedLanguage } from '@code-flow/trace-format'

export const CODE_TEMPLATES: Record<SupportedLanguage, string> = {
  python: `def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)

result = factorial(5)
print(f"5! = {result}")
`,

  javascript: `function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

const result = fibonacci(6);
console.log(\`fib(6) = \${result}\`);
`,

  typescript: `function bubbleSort(arr: number[]): number[] {
  const sorted = [...arr];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = 0; j < sorted.length - i - 1; j++) {
      if (sorted[j]! > sorted[j + 1]!) {
        [sorted[j], sorted[j + 1]] = [sorted[j + 1]!, sorted[j]!];
      }
    }
  }
  return sorted;
}

const result = bubbleSort([64, 34, 25, 12, 22, 11, 90]);
console.log(result);
`,

  c: `#include <stdio.h>
#include <stdlib.h>

int main() {
    int *arr = (int *)malloc(5 * sizeof(int));
    for (int i = 0; i < 5; i++) {
        arr[i] = i * 10;
    }

    int sum = 0;
    for (int i = 0; i < 5; i++) {
        sum += arr[i];
    }

    printf("Sum: %d\\n", sum);
    free(arr);
    return 0;
}
`,

  cpp: `#include <iostream>
#include <vector>
#include <memory>

int main() {
    auto nums = std::make_unique<std::vector<int>>();
    nums->push_back(10);
    nums->push_back(20);
    nums->push_back(30);

    int total = 0;
    for (const auto& n : *nums) {
        total += n;
    }

    std::cout << "Total: " << total << std::endl;
    return 0;
}
`,

  rust: `fn main() {
    let s1 = String::from("hello");
    let s2 = s1; // ownership moves to s2

    let s3 = String::from("world");
    let len = calculate_length(&s3); // borrow s3

    println!("{s2} {s3}, length: {len}");
}

fn calculate_length(s: &String) -> usize {
    s.len()
}
`,

  go: `package main

import "fmt"

func main() {
    nums := []int{1, 2, 3, 4, 5}
    ch := make(chan int)

    go func() {
        sum := 0
        for _, n := range nums {
            sum += n
        }
        ch <- sum
    }()

    result := <-ch
    fmt.Printf("Sum: %d\\n", result)
}
`,

  csharp: `using System;
using System.Collections.Generic;

class Program {
    static void Main() {
        var numbers = new List<int> { 1, 2, 3, 4, 5 };
        var doubled = new List<int>();

        foreach (var n in numbers) {
            doubled.Add(n * 2);
        }

        Console.WriteLine(string.Join(", ", doubled));
    }
}
`,
}

export const LANGUAGE_DISPLAY_NAMES: Record<SupportedLanguage, string> = {
  python: 'Python',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  c: 'C',
  cpp: 'C++',
  csharp: 'C#',
  rust: 'Rust',
  go: 'Go',
}
