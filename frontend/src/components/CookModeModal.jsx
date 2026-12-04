import React, { useState, useEffect, useRef } from 'react';
import { X, Play, Pause, RotateCcw, Check } from 'lucide-react';
import { playTimerChime } from '../utils/nutrition';

export default function CookModeModal({ recipe, initialServings, onLogCook, onClose }) {
  const steps = recipe.steps || [];
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState(new Set());
  const [servings, setServings] = useState(initialServings || 2);

  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const timerRef = useRef(null);

  const activeStepText = steps[currentStep] || '';
  const detectedTimeMatch = activeStepText.match(/(\d+)\s*(?:minute|min|hour|hr)/i);
  let detectedSeconds = 0;
  if (detectedTimeMatch) {
    const val = parseInt(detectedTimeMatch[1], 10);
    const isHour = /hour|hr/i.test(detectedTimeMatch[0]);
    detectedSeconds = isHour ? val * 3600 : val * 60;
  }

  useEffect(() => {
    if (timerRunning && timerSeconds > 0) {
      timerRef.current = setInterval(() => {
        setTimerSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            setTimerRunning(false);
            playTimerChime();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [timerRunning, timerSeconds]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') {
        setCurrentStep((prev) => Math.min(Math.max(0, steps.length - 1), prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentStep((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steps.length]);

  const toggleStepDone = (idx) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="cook-overlay">
      <div className="cook-modal">
        <div className="cook-header">
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--primary-rose)', textTransform: 'uppercase' }}>
              Hands-Free Cook Mode
            </div>
            <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '22px', color: 'var(--heading-deep)', margin: 0 }}>
              {recipe.name}
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--primary-berry)' }}>Servings:</span>
              <button className="stepper-btn" onClick={() => setServings(Math.max(1, servings - 1))}>-</button>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--heading-deep)' }}>{servings}</span>
              <button className="stepper-btn" onClick={() => setServings(Math.min(12, servings + 1))}>+</button>
            </div>
            <button
              onClick={onClose}
              style={{ border: 'none', background: 'var(--blush-bg)', color: 'var(--primary-berry)', padding: '6px', borderRadius: '12px', cursor: 'pointer' }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="cook-body">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 600, color: 'var(--primary-rose-dark)', marginBottom: '8px' }}>
            <span>Step {currentStep + 1} of {steps.length}</span>
            <span>{steps.length ? Math.round(((currentStep + 1) / steps.length) * 100) : 100}% Complete</span>
          </div>
          <div style={{ height: '6px', background: 'var(--pink-border)', borderRadius: '3px', overflow: 'hidden', marginBottom: '24px' }}>
            <div
              style={{
                height: '100%',
                background: 'linear-gradient(to right, var(--primary-rose), var(--primary-rose-dark))',
                width: `${steps.length ? ((currentStep + 1) / steps.length) * 100 : 100}%`,
                transition: 'width 0.3s ease'
              }}
            />
          </div>

          <div key={currentStep} className="cook-step-card step-transition">
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--primary-rose-dark)', marginBottom: '10px', textTransform: 'uppercase' }}>
              Current Instruction
            </div>
            <div className="cook-step-text">
              {activeStepText}
            </div>

            {(detectedSeconds > 0 || timerSeconds > 0) && (
              <div className={`cook-timer-box ${timerRunning ? 'timer-active-pulse' : ''}`}>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--primary-rose-dark)', textTransform: 'uppercase' }}>
                    Step Timer {detectedTimeMatch ? `(${detectedTimeMatch[0]})` : ''}
                  </div>
                  <div className="cook-timer-display">
                    {formatTimer(timerSeconds || detectedSeconds)}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  {!timerRunning ? (
                    <button
                      className="btn-primary"
                      onClick={() => {
                        if (timerSeconds === 0) setTimerSeconds(detectedSeconds);
                        setTimerRunning(true);
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px' }}
                    >
                      <Play size={16} fill="#ffffff" /> Start Timer
                    </button>
                  ) : (
                    <button
                      className="btn-secondary"
                      onClick={() => setTimerRunning(false)}
                      style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px' }}
                    >
                      <Pause size={16} /> Pause
                    </button>
                  )}
                  <button
                    className="btn-secondary"
                    onClick={() => { setTimerRunning(false); setTimerSeconds(detectedSeconds); }}
                    title="Reset Timer"
                  >
                    <RotateCcw size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginBottom: '20px', flexWrap: 'wrap' }}>
            {steps.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentStep(idx)}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  border: idx === currentStep ? '2px solid var(--primary-rose)' : '1px solid var(--border-medium)',
                  background: completedSteps.has(idx) ? '#dcfce7' : idx === currentStep ? 'var(--blush-bg)' : '#ffffff',
                  color: completedSteps.has(idx) ? '#166534' : idx === currentStep ? 'var(--primary-rose)' : '#6b7280',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                {completedSteps.has(idx) ? <Check size={12} style={{ margin: 'auto' }} /> : idx + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="cook-footer">
          <button
            className="btn-secondary"
            disabled={currentStep === 0}
            onClick={() => setCurrentStep((prev) => Math.max(0, prev - 1))}
          >
            Previous Step
          </button>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600, color: 'var(--heading-deep)' }}>
            <input
              type="checkbox"
              checked={completedSteps.has(currentStep)}
              onChange={() => toggleStepDone(currentStep)}
              style={{ accentColor: 'var(--primary-rose)' }}
            />
            Mark Step Completed
          </label>

          {currentStep < steps.length - 1 ? (
            <button
              className="btn-primary"
              onClick={() => {
                toggleStepDone(currentStep);
                setCurrentStep((prev) => Math.min(steps.length - 1, prev + 1));
              }}
            >
              Next Step
            </button>
          ) : (
            <button
              className="btn-primary"
              onClick={() => {
                onLogCook();
                onClose();
              }}
              style={{ background: 'linear-gradient(135deg, #16a34a, #15803d)' }}
            >
              Finish & Log Meal!
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
