import { useCallback, useEffect, useState } from 'react';
import { validateCourse, type Course } from '../utils/courses';

const STORAGE_KEY = 'jinger.courses';

function load(): Course[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is Course =>
        item && typeof item.id === 'string' && typeof item.name === 'string',
    );
  } catch {
    return [];
  }
}

export function useCourses() {
  const [courses, setCourses] = useState<Course[]>(() => load());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(courses));
    } catch {
      // 存储不可用时保持内存态
    }
  }, [courses]);

  const add = useCallback((input: Omit<Course, 'id'>): string[] | null => {
    const errors = validateCourse(input);
    if (errors.length > 0) {
      return errors;
    }

    setCourses(prev => [
      ...prev,
      { ...input, id: `c${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}` },
    ]);
    return null;
  }, []);

  const update = useCallback((id: string, input: Omit<Course, 'id'>): string[] | null => {
    const errors = validateCourse(input);
    if (errors.length > 0) {
      return errors;
    }

    setCourses(prev => prev.map(c => (c.id === id ? { ...input, id } : c)));
    return null;
  }, []);

  const remove = useCallback((id: string) => {
    setCourses(prev => prev.filter(c => c.id !== id));
  }, []);

  return { courses, add, update, remove };
}
