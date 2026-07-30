import { useEffect, useState, useRef } from "react";
// Import Line chart component from react-chartjs-2
import { Line } from "react-chartjs-2";
// Import Chart.js modules and register required primitives
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from "chart.js";
import { socket } from "../services/socket"; // Unified Socket.IO connection

// Register Chart.js modules (mandatory for rendering)
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend
);

const MAX_POINTS = 150; // Maximum sample points displayed simultaneously (sliding window size)

export default function LiveGraph({ deviceId = "esp32-01", height = "18rem" }) {
  // State for storing telemetry data points
  const [dataPoints, setDataPoints] = useState([]);
  const bufferRef = useRef([]);
  const lastPacketRef = useRef(0);

  useEffect(() => {
    // Clear buffer on mount
    bufferRef.current = [];
    lastPacketRef.current = 0;

    // 1. Socket handler for real-time live ECG telemetry
    function handleLive(payload) {
      if (payload.deviceId !== deviceId) return;
      lastPacketRef.current = Date.now();
      bufferRef.current.push(...payload.samples);
    }

    // 2. Socket handler for pushed API telemetry
    function handleEcgData(val) {
      if (val === undefined || val === null) return;
      lastPacketRef.current = Date.now();
      const samples = Array.isArray(val) ? val : [Number(val)];
      bufferRef.current.push(...samples);
    }

    // Subscribe to socket events
    socket.on("ecg:live", handleLive);
    socket.on("ecg-data", handleEcgData);

    // Smooth feed interval for streaming telemetry buffer to chart
    const feedInterval = setInterval(() => {
      const bufferSize = bufferRef.current.length;
      if (bufferSize === 0) return;

      let pullCount = 3; 
      if (bufferSize > 150) {
        pullCount = 15; 
      } else if (bufferSize > 80) {
        pullCount = 8;
      } else if (bufferSize > 40) {
        pullCount = 5;
      }

      const toAdd = bufferRef.current.splice(0, pullCount);
      setDataPoints((prev) => {
        const next = [...prev, ...toAdd];
        return next.slice(-MAX_POINTS);
      });
    }, 30);

    // Activity check: clear waveform if no hardware packet arrives for > 3.5s
    const inactivityInterval = setInterval(() => {
      if (lastPacketRef.current > 0 && Date.now() - lastPacketRef.current > 3500) {
        setDataPoints([]);
        bufferRef.current = [];
      }
    }, 1000);

    // Unsubscribe listeners on unmount
    return () => {
      socket.off("ecg:live", handleLive);
      socket.off("ecg-data", handleEcgData);
      clearInterval(feedInterval);
      clearInterval(inactivityInterval);
    };
  }, [deviceId]);

  const hasData = dataPoints.length > 0;

  // Format dataset for Chart.js
  const chartData = {
    labels: Array.from({ length: dataPoints.length }, (_, i) => ""),
    datasets: [
      {
        label: "ECG Waveform",
        data: dataPoints,
        borderColor: "#F1652C",
        borderWidth: 2.5,
        pointRadius: 0,
        fill: false,
        tension: 0.2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        enabled: false,
      },
    },
    scales: {
      x: {
        grid: {
          display: true,
          color: "rgba(0, 0, 0, 0.04)",
        },
        ticks: {
          display: false,
        },
      },
      y: {
        grid: {
          display: true,
          color: "rgba(0, 0, 0, 0.04)",
        },
        ticks: {
          display: false,
        },
      },
    },
  };

  return (
    <div style={{ height }} className="w-full">
      {hasData ? (
        <Line data={chartData} options={chartOptions} />
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center text-muted text-sm gap-2">
          💓 Waiting for sensor data from {deviceId}...
        </div>
      )}
    </div>
  );
}
