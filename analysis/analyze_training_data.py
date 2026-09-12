#!/usr/bin/env python3
"""
LSTM Training Data Analyzer

Analyzes signal strength data collected from NS-3 simulations
for training the predictive handover LSTM model.
"""

import argparse
import csv
import json
import os
import sys
from datetime import datetime

try:
    import numpy as np
    import matplotlib.pyplot as plt
    HAS_PLOTTING = True
except ImportError:
    HAS_PLOTTING = False
    print("Warning: matplotlib/numpy not available. Text analysis only.")


def parse_args():
    parser = argparse.ArgumentParser(description='Analyze LSTM training data')
    parser.add_argument('--input', '-i', required=True, 
                        help='Input CSV file with training data')
    parser.add_argument('--output', '-o', default='analysis_results.json',
                        help='Output JSON file with statistics')
    parser.add_argument('--plot', '-p', action='store_true',
                        help='Generate plots (requires matplotlib)')
    parser.add_argument('--window', '-w', type=int, default=10,
                        help='Window size for LSTM sequence (default: 10)')
    return parser.parse_args()


def load_data(filename):
    """Load training data from CSV file."""
    data = []
    with open(filename, 'r') as f:
        reader = csv.DictReader(f)
        for row in reader:
            try:
                data.append({
                    'timestamp': float(row['timestamp']),
                    'distance': float(row['distance']),
                    'rssi': float(row['rssi']),
                    'rssi_trend': float(row['rssi_trend']),
                    'packet_loss_rate': float(row['packet_loss_rate']),
                    'throughput': float(row['throughput']),
                    'handover': int(row['handover'])
                })
            except (KeyError, ValueError) as e:
                continue
    return data


def analyze_data(data):
    """Analyze the training data and return statistics."""
    if not data:
        return {}
    
    timestamps = [d['timestamp'] for d in data]
    distances = [d['distance'] for d in data]
    rssis = [d['rssi'] for d in data]
    trends = [d['rssi_trend'] for d in data]
    plrs = [d['packet_loss_rate'] for d in data]
    throughputs = [d['throughput'] for d in data]
    handovers = [d['handover'] for d in data]
    
    handover_indices = [i for i, h in enumerate(handovers) if h == 1]
    
    stats = {
        'total_samples': len(data),
        'duration_seconds': max(timestamps) - min(timestamps),
        'sampling_rate_hz': len(data) / (max(timestamps) - min(timestamps)) if timestamps else 0,
        
        'rssi': {
            'min': min(rssis),
            'max': max(rssis),
            'mean': sum(rssis) / len(rssis),
            'start': rssis[0],
            'end': rssis[-1],
            'handover_threshold': rssis[handover_indices[0]] if handover_indices else None
        },
        
        'distance': {
            'max_meters': max(distances),
            'start_meters': distances[0],
            'end_meters': distances[-1]
        },
        
        'packet_loss': {
            'mean': sum(plrs) / len(plrs),
            'max': max(plrs),
            'before_handover': plrs[handover_indices[0]-10] if handover_indices and handover_indices[0] >= 10 else None
        },
        
        'throughput': {
            'mean_mbps': sum(throughputs) / len(throughputs),
            'max_mbps': max(throughputs),
            'min_mbps': min(throughputs),
            'wifi_avg': None,
            'cellular_avg': None
        },
        
        'handovers': {
            'count': len(handover_indices),
            'times': [timestamps[i] for i in handover_indices] if handover_indices else [],
            'distances': [distances[i] for i in handover_indices] if handover_indices else []
        }
    }
    
    if handover_indices:
        first_handover = handover_indices[0]
        wifi_throughputs = throughputs[:first_handover]
        cellular_throughputs = throughputs[first_handover:]
        
        if wifi_throughputs:
            stats['throughput']['wifi_avg'] = sum(wifi_throughputs) / len(wifi_throughputs)
        if cellular_throughputs:
            stats['throughput']['cellular_avg'] = sum(cellular_throughputs) / len(cellular_throughputs)
    
    return stats


def check_lstm_readiness(data, window_size=10):
    """Check if data is suitable for LSTM training."""
    if len(data) < window_size * 2:
        return {
            'ready': False,
            'reason': f'Insufficient samples. Need at least {window_size*2}, got {len(data)}'
        }
    
    rssis = [d['rssi'] for d in data]
    issues = []
    
    if max(rssis) - min(rssis) < 10:
        issues.append('RSSI variation too small (< 10 dB)')
    
    handovers = sum(d['handover'] for d in data)
    if handovers == 0:
        issues.append('No handover events recorded')
    
    timestamps = [d['timestamp'] for d in data]
    intervals = [timestamps[i+1] - timestamps[i] for i in range(len(timestamps)-1)]
    avg_interval = sum(intervals) / len(intervals)
    max_deviation = max(abs(i - avg_interval) for i in intervals)
    
    if max_deviation > 0.05:
        issues.append(f'Irregular sampling (max deviation: {max_deviation*1000:.1f}ms)')
    
    return {
        'ready': len(issues) == 0,
        'window_size': window_size,
        'samples': len(data),
        'sequences_possible': len(data) - window_size + 1,
        'avg_sampling_interval_ms': avg_interval * 1000,
        'issues': issues
    }


def print_summary(stats, lstm_check):
    """Print formatted summary."""
    print("\n" + "="*60)
    print("LSTM TRAINING DATA ANALYSIS")
    print("="*60)
    
    print(f"\nDataset Overview:")
    print(f"   Total samples: {stats['total_samples']}")
    print(f"   Duration: {stats['duration_seconds']:.1f} seconds")
    print(f"   Sampling rate: {stats['sampling_rate_hz']:.1f} Hz")
    
    print(f"\nSignal Characteristics:")
    rssi = stats['rssi']
    print(f"   RSSI range: {rssi['min']:.1f} to {rssi['max']:.1f} dBm")
    print(f"   RSSI mean: {rssi['mean']:.1f} dBm")
    print(f"   RSSI drop: {rssi['start'] - rssi['end']:.1f} dB")
    if rssi['handover_threshold']:
        print(f"   Handover at: {rssi['handover_threshold']:.1f} dBm")
    
    print(f"\nMobility:")
    dist = stats['distance']
    print(f"   Max distance: {dist['max_meters']:.1f} m")
    
    print(f"\nHandover Events:")
    ho = stats['handovers']
    print(f"   Count: {ho['count']}")
    if ho['times']:
        print(f"   Times: {', '.join(f'{t:.1f}s' for t in ho['times'][:5])}")
    
    print(f"\nThroughput:")
    thr = stats['throughput']
    print(f"   Overall average: {thr['mean_mbps']:.1f} Mbps")
    if thr['wifi_avg']:
        print(f"   WiFi average: {thr['wifi_avg']:.1f} Mbps")
    if thr['cellular_avg']:
        print(f"   4G average: {thr['cellular_avg']:.1f} Mbps")
    
    print(f"\nLSTM Training Readiness:")
    if lstm_check['ready']:
        print(f"   READY for training")
        print(f"   Window size: {lstm_check['window_size']}")
        print(f"   Possible sequences: {lstm_check['sequences_possible']}")
    else:
        print(f"   NOT READY")
        for issue in lstm_check['issues']:
            print(f"      - {issue}")
    
    print("\n" + "="*60)


def main():
    args = parse_args()
    
    if not os.path.exists(args.input):
        print(f"Error: Input file not found: {args.input}")
        sys.exit(1)
    
    print(f"Loading data from: {args.input}")
    data = load_data(args.input)
    
    if not data:
        print("Error: No valid data found in file")
        sys.exit(1)
    
    print(f"Loaded {len(data)} samples")
    
    stats = analyze_data(data)
    lstm_check = check_lstm_readiness(data, args.window)
    print_summary(stats, lstm_check)
    
    results = {
        'timestamp': datetime.now().isoformat(),
        'input_file': args.input,
        'statistics': stats,
        'lstm_readiness': lstm_check
    }
    
    with open(args.output, 'w') as f:
        json.dump(results, f, indent=2)
    
    print(f"\nResults saved to: {args.output}")
    sys.exit(0 if lstm_check['ready'] else 1)


if __name__ == '__main__':
    main()
