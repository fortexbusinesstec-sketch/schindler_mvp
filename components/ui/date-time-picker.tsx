'use client';

import { useState, useEffect, useRef } from 'react';
import { Calendar, Clock, ChevronLeft, ChevronRight, Sun, Moon } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface DateTimePickerProps {
  value: string | null;
  onChange: (value: string | null) => void;
  showQuickOptions?: boolean;
}

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function DateTimePicker({ value, onChange, showQuickOptions = true }: DateTimePickerProps) {
  const [dateOpen, setDateOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(value ? new Date(value) : null);
  const [hours, setHours] = useState<number>(value ? new Date(value).getHours() : 9);
  const [minutes, setMinutes] = useState<number>(value ? new Date(value).getMinutes() : 0);
  const [isAm, setIsAm] = useState<boolean>(value ? new Date(value).getHours() < 12 : true);
  const [datePos, setDatePos] = useState({ top: 0, left: 0 });
  const [timePos, setTimePos] = useState({ top: 0, left: 0 });
  
  const dateRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value) {
      const date = new Date(value);
      setSelectedDate(date);
      setHours(date.getHours());
      setMinutes(date.getMinutes());
      setIsAm(date.getHours() < 12);
    }
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dateRef.current && !dateRef.current.contains(event.target as Node)) {
        setDateOpen(false);
      }
      if (timeRef.current && !timeRef.current.contains(event.target as Node)) {
        setTimeOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const openDate = () => {
    if (dateRef.current) {
      const rect = dateRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const dropdownHeight = 320;
      let top = rect.bottom + 4;
      if (top + dropdownHeight > viewportHeight) {
        top = rect.top - dropdownHeight - 4;
      }
      setDatePos({ top, left: rect.left });
    }
    setDateOpen(true);
    setTimeOpen(false);
  };

  const openTime = () => {
    if (timeRef.current) {
      const rect = timeRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const dropdownHeight = 250;
      let top = rect.bottom + 4;
      if (top + dropdownHeight > viewportHeight) {
        top = rect.top - dropdownHeight - 4;
      }
      setTimePos({ top, left: Math.min(rect.left, window.innerWidth - 240) });
    }
    setTimeOpen(true);
    setDateOpen(false);
  };

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay();
    
    return { daysInMonth, startingDay };
  };

  const handleDateSelect = (day: number) => {
    const newDate = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day, hours, minutes, 0, 0);
    setSelectedDate(newDate);
    setDateOpen(false);
    onChange(newDate.toISOString());
  };

  const handleTimeChange = (newHours: number, newMinutes: number) => {
    setHours(newHours);
    setMinutes(newMinutes);
    if (selectedDate) {
      const newDate = new Date(selectedDate);
      newDate.setHours(newHours, newMinutes, 0, 0);
      onChange(newDate.toISOString());
    }
  };

  const handleAmPmChange = (am: boolean) => {
    setIsAm(am);
    let newHours = hours;
    if (am && hours >= 12) {
      newHours = hours - 12;
    } else if (!am && hours < 12) {
      newHours = hours + 12;
    }
    if (newHours !== hours) {
      setHours(newHours);
      if (selectedDate) {
        const newDate = new Date(selectedDate);
        newDate.setHours(newHours, minutes, 0, 0);
        onChange(newDate.toISOString());
      }
    }
  };

  const setQuickOption = (minutesToAdd: number) => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + minutesToAdd);
    now.setSeconds(0);
    now.setMilliseconds(0);
    
    setSelectedDate(now);
    setHours(now.getHours());
    setMinutes(now.getMinutes());
    setIsAm(now.getHours() < 12);
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    onChange(now.toISOString());
    setTimeOpen(false);
  };

  const formatDisplayDate = () => {
    if (!selectedDate) return 'Seleccionar';
    return `${selectedDate.getDate().toString().padStart(2, '0')} de ${MONTHS[selectedDate.getMonth()].slice(0, 3)}`;
  };

  const formatDisplayTime = () => {
    const h12 = hours % 12 || 12;
    const ampm = hours < 12 ? 'AM' : 'PM';
    return `${h12}:${minutes.toString().padStart(2, '0')} ${ampm}`;
  };

  const { daysInMonth, startingDay } = getDaysInMonth(currentMonth);
  const displayHours = hours % 12 || 12;

  return (
    <div className="flex gap-3">
      {/* Date Picker */}
      <div ref={dateRef} className="flex-1 relative">
        <button
          type="button"
          onMouseDown={openDate}
          className="w-full flex items-center gap-2 px-3 py-2.5 bg-white border border-slate-200 rounded-lg hover:border-slate-300 transition-colors text-left"
        >
          <Calendar className="h-4 w-4 text-slate-400" />
          <span className="text-sm text-slate-900">{formatDisplayDate()}</span>
        </button>

        {dateOpen && (
          <div 
            className="fixed z-[100] bg-white border border-slate-200 rounded-lg shadow-xl w-64 overflow-hidden"
            style={{ top: datePos.top, left: datePos.left }}
          >
            <div className="p-3">
              <div className="flex items-center justify-between mb-3">
                <button
                  type="button"
                  onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))}
                  className="p-1 hover:bg-slate-100 rounded transition-colors"
                >
                  <ChevronLeft className="h-4 w-4 text-slate-600" />
                </button>
                <span className="font-medium text-sm text-slate-900">
                  {MONTHS[currentMonth.getMonth()]} {currentMonth.getFullYear()}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
                  className="p-1 hover:bg-slate-100 rounded transition-colors"
                >
                  <ChevronRight className="h-4 w-4 text-slate-600" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-0.5 mb-1">
                {DAYS.map(day => (
                  <div key={day} className="text-center text-xs font-medium text-slate-400 py-1">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-0.5">
                {Array.from({ length: startingDay }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-8" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const isSelected = selectedDate &&
                    selectedDate.getDate() === day &&
                    selectedDate.getMonth() === currentMonth.getMonth() &&
                    selectedDate.getFullYear() === currentMonth.getFullYear();
                  const isToday = new Date().getDate() === day &&
                    new Date().getMonth() === currentMonth.getMonth() &&
                    new Date().getFullYear() === currentMonth.getFullYear();

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleDateSelect(day)}
                      className={`h-8 w-full rounded-md text-sm transition-all ${
                        isSelected
                          ? 'bg-slate-900 text-white hover:bg-slate-800'
                          : isToday
                          ? 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                          : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-100 p-2">
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  today.setHours(hours, minutes, 0, 0);
                  setSelectedDate(today);
                  setCurrentMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                  onChange(today.toISOString());
                  setDateOpen(false);
                }}
                className="w-full text-center text-xs text-blue-600 hover:text-blue-700 font-medium py-1"
              >
                Hoy
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Time Picker */}
      <div ref={timeRef} className="w-36 relative">
        <button
          type="button"
          onMouseDown={openTime}
          className="w-full flex items-center gap-2 px-3 py-2.5 bg-white border border-slate-200 rounded-lg hover:border-slate-300 transition-colors text-left"
        >
          <Clock className="h-4 w-4 text-slate-400" />
          <span className="text-sm text-slate-900">{formatDisplayTime()}</span>
        </button>

        {timeOpen && (
          <div 
            className="fixed z-[100] bg-white border border-slate-200 rounded-lg shadow-xl w-56 overflow-hidden"
            style={{ top: timePos.top, left: timePos.left }}
          >
            <div className="p-3 border-b border-slate-100">
              <div className="flex items-center justify-center gap-1">
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => {
                      const newH = displayHours === 12 ? 1 : displayHours + 1;
                      const actualHours = isAm ? (newH === 12 ? 0 : newH) : (newH === 12 ? 12 : newH + 12);
                      handleTimeChange(actualHours, minutes);
                    }}
                    className="p-1 hover:bg-slate-100 rounded transition-colors"
                  >
                    <ChevronLeft className="h-3 w-3 text-slate-400 rotate-90" />
                  </button>
                  <div className="w-12 h-10 flex items-center justify-center bg-slate-50 rounded border border-slate-200 text-lg font-semibold text-slate-900">
                    {displayHours}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newH = displayHours === 1 ? 12 : displayHours - 1;
                      const actualHours = isAm ? (newH === 12 ? 0 : newH) : (newH === 12 ? 12 : newH + 12);
                      handleTimeChange(actualHours, minutes);
                    }}
                    className="p-1 hover:bg-slate-100 rounded transition-colors"
                  >
                    <ChevronLeft className="h-3 w-3 text-slate-400 -rotate-90" />
                  </button>
                </div>

                <span className="text-xl font-bold text-slate-300">:</span>

                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => handleTimeChange(hours, (minutes + 5) % 60)}
                    className="p-1 hover:bg-slate-100 rounded transition-colors"
                  >
                    <ChevronLeft className="h-3 w-3 text-slate-400 rotate-90" />
                  </button>
                  <div className="w-12 h-10 flex items-center justify-center bg-slate-50 rounded border border-slate-200 text-lg font-semibold text-slate-900">
                    {minutes.toString().padStart(2, '0')}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTimeChange(hours, (minutes + 55) % 60)}
                    className="p-1 hover:bg-slate-100 rounded transition-colors"
                  >
                    <ChevronLeft className="h-3 w-3 text-slate-400 -rotate-90" />
                  </button>
                </div>

                <div className="flex flex-col gap-1 ml-2">
                  <button
                    type="button"
                    onClick={() => handleAmPmChange(true)}
                    className={`px-2 py-1.5 rounded text-xs font-semibold transition-all flex items-center gap-1 ${
                      isAm
                        ? 'bg-amber-100 text-amber-700 border border-amber-200'
                        : 'bg-slate-50 text-slate-500 hover:bg-slate-100 border border-transparent'
                    }`}
                  >
                    <Sun className="h-3 w-3" />
                    AM
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAmPmChange(false)}
                    className={`px-2 py-1.5 rounded text-xs font-semibold transition-all flex items-center gap-1 ${
                      !isAm
                        ? 'bg-indigo-100 text-indigo-700 border border-indigo-200'
                        : 'bg-slate-50 text-slate-500 hover:bg-slate-100 border border-transparent'
                    }`}
                  >
                    <Moon className="h-3 w-3" />
                    PM
                  </button>
                </div>
              </div>
            </div>

            {showQuickOptions && (
              <div className="p-2 bg-slate-50">
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setQuickOption(45)}
                    className="text-xs py-1.5 px-2 bg-white border border-slate-200 rounded hover:bg-slate-50 text-slate-700 transition-colors"
                  >
                    Ahora + 45 min
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickOption(120)}
                    className="text-xs py-1.5 px-2 bg-white border border-slate-200 rounded hover:bg-slate-50 text-slate-700 transition-colors"
                  >
                    Ahora + 2 h
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickOption(180)}
                    className="text-xs py-1.5 px-2 bg-white border border-slate-200 rounded hover:bg-slate-50 text-slate-700 transition-colors"
                  >
                    Ahora + 3 h
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickOption(1440)}
                    className="text-xs py-1.5 px-2 bg-white border border-slate-200 rounded hover:bg-slate-50 text-slate-700 transition-colors"
                  >
                    Mañana
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
