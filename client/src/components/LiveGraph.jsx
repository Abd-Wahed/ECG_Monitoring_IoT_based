import { useEffect, useState, useRef } from "react";
// react-chartjs-2 থেকে Line চার্ট কম্পোনেন্ট ইম্পোর্ট করছি
import { Line } from "react-chartjs-2";
// chart.js থেকে প্রয়োজনীয় কোড ও মডিউল রেজিস্টার করার জন্য ইম্পোর্ট
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from "chart.js";
import { socket } from "../services/socket"; // আমাদের একীভূত সকেট কানেকশন

// ChartJS এর মডিউলগুলো রেজিস্টার করা হচ্ছে (এটি রেন্ডারিং এর জন্য আবশ্যক)
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend
);

const MAX_POINTS = 150; // গ্রাফে একসাথে সর্বোচ্চ কতটি স্যাম্পল পয়েন্ট দেখাবো (স্ক্রলিং উইন্ডো সাইজ)

export default function LiveGraph({ deviceId = "esp32-01", height = "18rem" }) {
  // গ্রাফের ডেটা পয়েন্টগুলো স্টোর করার জন্য স্টেট
  const [dataPoints, setDataPoints] = useState([]);
  const bufferRef = useRef([]);

  useEffect(() => {
    // বাফার খালি করা
    bufferRef.current = [];

    // ১. সকেট থেকে লাইভ ইসিজি স্যাম্পল ডেটা পাওয়ার হ্যান্ডলার
    function handleLive(payload) {
      if (payload.deviceId !== deviceId) return;
      bufferRef.current.push(...payload.samples);
    }

    // ২. সরাসরি POST /api/ecg-push এপিআই দিয়ে পুশ করা ডেটার সকেট লিসেনার হ্যান্ডলার
    function handleEcgData(val) {
      if (val === undefined || val === null) return;
      const samples = Array.isArray(val) ? val : [Number(val)];
      bufferRef.current.push(...samples);
    }

    // সকেট লিসেনার অন করা হচ্ছে
    socket.on("ecg:live", handleLive);
    socket.on("ecg-data", handleEcgData);

    // স্থির গতিতে বাফার থেকে ডেটা নিয়ে গ্রাফে ফিড করার ইন্টারভাল (বাটার স্মুথ স্ক্রলিং ইফেক্ট)
    const feedInterval = setInterval(() => {
      const bufferSize = bufferRef.current.length;
      if (bufferSize === 0) return;

      // নেটওয়ার্ক জিটার হ্যান্ডেল করতে ডাইনামিক পুল সাইজ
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
    }, 30); // প্রতি ৩০ মিলি সেকেন্ড পর পর গ্রাফ স্ক্রল করবে

    // মেমোরি লিক এড়াতে কম্পোনেন্ট আনমাউন্ট হওয়ার সময় সকেট লিসেনার এবং ইন্টারভাল অফ করছি
    return () => {
      socket.off("ecg:live", handleLive);
      socket.off("ecg-data", handleEcgData);
      clearInterval(feedInterval);
    };
  }, [deviceId]);

  const hasData = dataPoints.length > 0;

  // Chart.js কে পাস করার জন্য ডেটা ফরম্যাট
  const chartData = {
    // X-অক্ষের জন্য প্রতিটি পয়েন্টের লেবেল (এখানে আমরা খালি স্ট্রিং দিচ্ছি যেন কোনো টেক্সট না দেখায়)
    labels: Array.from({ length: dataPoints.length }, (_, i) => ""),
    datasets: [
      {
        label: "ECG Waveform",
        data: dataPoints,
        borderColor: "#F1652C", // আমাদের থিমের সাথে মিল রেখে সুন্দর অরেঞ্জ কালার লাইন
        borderWidth: 2.5,
        pointRadius: 0, // লাইনের উপর কোনো গোল ডট পয়েন্ট থাকবে না (স্মুথ দেখানোর জন্য)
        fill: false, // লাইনের নিচের অংশ কালার দিয়ে ফিল হবে না
        tension: 0.2, // লাইনটি হালকা কার্ভ দেখানোর জন্য টেনশন সেট করা
      },
    ],
  };

  // Chart.js এর কনফিগারেশন সেটিংস (আমাদের লাইভ স্ক্রলিং উপযোগী করার জন্য)
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false, // লাইভ ডেটা প্রতি সেকেন্ডে অনেকবার আসে, তাই ভালো পারফরম্যান্সের জন্য অ্যানিমেশন অফ রাখা হয়েছে
    plugins: {
      legend: {
        display: false, // লিজেন্ড বক্স হাইড করা হলো
      },
      tooltip: {
        enabled: false, // লাইভ গ্রাফে হোভার টুলটিপ বন্ধ করা হলো ভালো পারফরম্যান্সের জন্য
      },
    },
    scales: {
      x: {
        grid: {
          display: true, // লাইভ গ্রিড লাইন অন
          color: "rgba(0, 0, 0, 0.04)", // হালকা রঙের গ্রিডলাইন
        },
        ticks: {
          display: false, // X-অক্ষের রিডিং লেখা দেখাবে না
        },
      },
      y: {
        grid: {
          display: true,
          color: "rgba(0, 0, 0, 0.04)",
        },
        ticks: {
          display: false, // Y-অক্ষের রিডিং বা নাম্বার হাইড করা হলো
        },
      },
    },
  };

  return (
    <div style={{ height }} className="w-full">
      {hasData ? (
        // react-chartjs-2 এর Line চার্ট কম্পোনেন্ট রেন্ডার করা হচ্ছে
        <Line data={chartData} options={chartOptions} />
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center text-muted text-sm gap-2">
          💓 Waiting for sensor data from {deviceId}...
        </div>
      )}
    </div>
  );
}
