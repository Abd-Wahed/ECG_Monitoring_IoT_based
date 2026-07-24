% =========================================================================
% PART 1: DATA CAPTURE FROM ESP32
% =========================================================================
clear s;
close all;
clc;

comPort = "COM5";  
baudRate = 115200;
fs = 200;          
duration = 10;     
numSamples = fs * duration;
ecgRaw = zeros(numSamples, 1);

try
    disp('ESP32-connected...');
    s = serialport(comPort, baudRate);
    flush(s);
    
    disp('Recording raw ECG (10 second)...');
    
    i = 1;
    while i <= numSamples
        if s.NumBytesAvailable > 0
            dataStr = strtrim(readline(s));
            val = str2double(dataStr);
            
            if ~isnan(val) && ~isempty(val)
                ecgRaw(i) = val;
                i = i + 1;
            end
        end
    end
    
    disp('Capture complete! data processing start...');
    clear s; 
    
catch ME
    clear s;
    rethrow(ME);
end


% =========================================================================
% PART 2: THESIS PUBLICATION-QUALITY ECG FILTERING & ANALYSIS
% =========================================================================

t = (0:length(ecgRaw)-1) / fs;

% --- 1. DESIGN DIGITAL FILTERS ---
% A. 50Hz Power-line Notch Filter
wo = 50 / (fs/2); 
bw = wo / 35; % Quality factor
[b_notch, a_notch] = iirnotch(wo, bw);

% B. Bandpass Butterworth Filter (0.5 Hz to 40 Hz)
[b_bp, a_bp] = butter(2, [0.5 40] / (fs/2), 'bandpass');

% --- 2. APPLY FILTERS (Zero-Phase Filtering) ---
ecgNotched = filtfilt(b_notch, a_notch, ecgRaw);
ecgFiltered = filtfilt(b_bp, a_bp, ecgNotched);

% Re-center voltage baseline for 12-bit ADC visualization
ecgFilteredScaled = ecgFiltered + mean(ecgRaw); 


% =========================================================================
% FIGURE 1: TIME DOMAIN COMPARISON (Raw vs. Filtered ECG)
% =========================================================================
fig1 = figure('Color', [1 1 1], 'Units', 'inches', 'Position', [1 1 7 5]);

zoomTime = (t >= 2 & t <= 6); % 4 seconds zoom for clear wave details

subplot(2,1,1);
plot(t(zoomTime), ecgRaw(zoomTime), 'Color', [0.85 0.325 0.098], 'LineWidth', 1.2);
title('(a) Raw Electrocardiogram (ECG) Signal with Noise', 'FontName', 'Arial', 'FontSize', 11, 'FontWeight', 'bold');
ylabel('Amplitude (ADC Counts)', 'FontName', 'Arial', 'FontSize', 10);
grid on; set(gca, 'FontSize', 9, 'GridAlpha', 0.15);
xlim([2 6]);

subplot(2,1,2);
plot(t(zoomTime), ecgFilteredScaled(zoomTime), 'Color', [0 0.447 0.741], 'LineWidth', 1.4);
title('(b) Filtered ECG Signal (0.5 Hz - 40 Hz Bandpass + 50 Hz Notch)', 'FontName', 'Arial', 'FontSize', 11, 'FontWeight', 'bold');
xlabel('Time (seconds)', 'FontName', 'Arial', 'FontSize', 10);
ylabel('Amplitude (ADC Counts)', 'FontName', 'Arial', 'FontSize', 10);
grid on; set(gca, 'FontSize', 9, 'GridAlpha', 0.15);
xlim([2 6]);

exportgraphics(fig1, 'Figure1_TimeDomain_Comparison.png', 'Resolution', 300);


% =========================================================================
% FIGURE 2: FREQUENCY SPECTRUM ANALYSIS (FFT Before & After)
% =========================================================================
fig2 = figure('Color', [1 1 1], 'Units', 'inches', 'Position', [1 1 7 5]);

N = length(ecgRaw);
f = (0:N-1)*(fs/N);
f_half = f(1:floor(N/2));

Y_raw = abs(fft(ecgRaw - mean(ecgRaw))) / N;
Y_filt = abs(fft(ecgFiltered)) / N;

subplot(2,1,1);
plot(f_half, Y_raw(1:floor(N/2)), 'Color', [0.85 0.325 0.098], 'LineWidth', 1.2);
title('(a) FFT Frequency Spectrum of Raw ECG Signal', 'FontName', 'Arial', 'FontSize', 11, 'FontWeight', 'bold');
ylabel('Magnitude', 'FontName', 'Arial', 'FontSize', 10);
xlim([0 80]); grid on; set(gca, 'FontSize', 9, 'GridAlpha', 0.15);

subplot(2,1,2);
plot(f_half, Y_filt(1:floor(N/2)), 'Color', [0 0.447 0.741], 'LineWidth', 1.2);
title('(b) FFT Frequency Spectrum After Notch and Bandpass Filtering', 'FontName', 'Arial', 'FontSize', 11, 'FontWeight', 'bold');
xlabel('Frequency (Hz)', 'FontName', 'Arial', 'FontSize', 10);
ylabel('Magnitude', 'FontName', 'Arial', 'FontSize', 10);
xlim([0 80]); grid on; set(gca, 'FontSize', 9, 'GridAlpha', 0.15);

exportgraphics(fig2, 'Figure2_FFT_Spectrum_Comparison.png', 'Resolution', 300);


% =========================================================================
% FIGURE 3: OVERLAID SIGNAL COMPARISON
% =========================================================================
fig3 = figure('Color', [1 1 1], 'Units', 'inches', 'Position', [1 1 7 3.5]);

plot(t(zoomTime), ecgRaw(zoomTime), 'Color', [0.7 0.7 0.7], 'LineWidth', 1.0, 'DisplayName', 'Raw Unfiltered Signal');
hold on;
plot(t(zoomTime), ecgFilteredScaled(zoomTime), 'Color', [0.85 0.098 0.098], 'LineWidth', 1.5, 'DisplayName', 'Filtered ECG Waveform');
hold off;

title('Overlay Comparison of Raw vs. Cleaned ECG Waveform', 'FontName', 'Arial', 'FontSize', 11, 'FontWeight', 'bold');
xlabel('Time (seconds)', 'FontName', 'Arial', 'FontSize', 10);
ylabel('Amplitude (ADC Counts)', 'FontName', 'Arial', 'FontSize', 10);
legend('Location', 'northeast');
grid on; set(gca, 'FontSize', 9, 'GridAlpha', 0.15);
xlim([2 6]);

exportgraphics(fig3, 'Figure3_Overlaid_Comparison.png', 'Resolution', 300);

disp('3 figure saved');
