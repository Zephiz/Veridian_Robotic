Hardware Parameters

Version: V1.0.4-0

Content

1 Mechanical Dimensions

1.1 Key Dimensions

1.2 Installation Platform

1.3 Mechanical Interfaces

1.4 Installation Range

1.5 Motion Interference Range

1.6 Body and Joint Coordinate System

1.7 Link Lengths of Body

1.8 Link Lengths of Leg

1.9 Joint Parameters

1.10 Sensor Coordinates

2 Electrical Interface

2.1 Interface Size

2.2 Network Architecture

2.3 Interface Definition

2.4 Cable Definition

2.5 Installation Steps for Cables

---

# 1 Mechanical Dimensions

## 1.1 Key Dimensions

[figure]

★

Key dimensions are measured while the robot is in a normal standing posture, with the legs slightly retracted toward the body.

## 1.2 Installation Platform

[figure]

## 1.3 Mechanical Interfaces

The 14 M4 holes in the two mounting rails can be used to secure the backload with the dimensions shown:

[figure]

## 1.4 Installation Range

The weight of the backload should be no more than 15kg, the height of the backload should be no more than 30cm, and the range of the backload is not recommended to exceed the following red area:

[figure]

The pass through for official cables is located on the back of the robot. When designing the backload, it is necessary to reserve at least 10mm from the top of the mounting rail as space for wiring.

[figure]

## 1.5 Motion Interference Range

Due to the large movement range of the leg joints of the Lynx M20 series robot, which can rotate above the robot's back plane in extreme cases, please take care to avoid any interference with the legs when installing backloads. As shown in the figure below, both the orange and blue spatial ranges can avoid interfering with the range of leg movement.

Under normal conditions, such as walking on flat ground or stairs, the leg movement range usually doesn't exceed the robot's back plane, users can consider appropriately expanding the installation range.

|  |  |
| --- | --- |
| [figure] | |
| [figure] | [figure] |

## 1.6 Body and Joint Coordinate System

[figure]

[figure]

★

The arc-shaped arrow indicates the positive direction of rotation for the joint coordinate system with the same color.

★

When all joints are at zero degrees, the coordinate systems are as shown below. Red is the x-axis, green is the y-axis, and blue is the z-axis.Please refer to the figure above for the axis of rotation and positive direction of rotation of the joint.

[figure]

## 1.7 Link Lengths of Body

[figure]

|  |  |  |
| --- | --- | --- |
| Parameter | Value | Description |
| Lbody | 0.82m | length of body |
| Lhip | 0.625m | distance between the centers of front HipY and rear HipY |
| Whip | 0.137m | distance between the centers of left HipX and right HipX |
| Wbody | 0.506m | width of body |

## 1.8 Link Lengths of Leg

[figure]

|  |  |  |
| --- | --- | --- |
| Parameter | Value | Description |
| L1 | 0.104m | distance between the centers of upper leg and HipX |
| L2 | 0.25m | length of upper leg |
| L3 | 0.029m | distance between the centers of upper leg and lower leg |
| L4 | 0.25m | length of lower leg |
| L5 | 0.073m | distance between the centers of lower leg and Wheel |
| RWheel | 0.18m | Wheel tyre diameter |

## 1.9 Joint Parameters

|  |  |  |
| --- | --- | --- |
| Joint | Range/Nominal Velocity | Max Torque |
| HipX | -35°~25° | 76Nm@72V |
| HipY | -140°~140° | 76Nm@72V |
| Knee | 22°~328° | 76Nm@72V |
| Foot | 68rad/s@72V | 21.6Nm@72V |

## 1.10 Sensor Coordinates

|  |  |  |  |
| --- | --- | --- | --- |
| Sensor | Coordinate system values  (relative to the body coordinate system) | | |
| X(mm) | Y(mm) | Z(mm) |
| IMU | 63.2 | -26.8 | -43.5 |
| Front Camera | 376.46 | 0 | 37.38 |
| Rear Camera | -376.46 | 0 | 37.38 |
| Front LiDAR | 320.28 | 0 | -13 |
| Rear LiDAR | -320.28 | 0 | -13 |

★

Additional dynamics parameters for Lynx M20 are available in the [URDF](https://github.com/DeepRoboticsLab/URDF_model) file provided.

---

# 2 Electrical Interface

## 2.1 Interface Size

M20

M20 Pro

Moving1Columns

Moving1Columns

[figure]

## 2.2 Network Architecture

Lynx M20

Lynx M20 Pro

## 2.3 Interface Definition

The robot provides power supply and communication interfaces. The maximum total power it can supply externally is 360W, of which the maximum total power for the 24V power supply interface is 250W and the USB interface provides a maximum external output of 5V 1.4A.

[figure]

[figure]

[Notes]The actual output range of the 72V external power supply interface is 56~84V.

## 2.4 Cable Definition

The robot provides official cables for each interface, with pin defined as described below.

### 72V 5A(56~84V)

|  |  |  |
| --- | --- | --- |
| Number | Color | Definition |
| 1 | Blue | GND |
| 2 | GND |
| 3 | Brown | VCC |
| 4 | VCC |

[Notes] The actual output range of the 72V external power supply interface is 56~84V.

### 24V 3A + Ethernet

|  |  |  |
| --- | --- | --- |
| Number | Color | Definition |
| 1 | Black | GND |
| 2 | Red | 24V |
| 3 | Brown | TX+ |
| 4 | Grey | TX- |
| 5 | Yellow | RX+ |
| 6 | White | TX2+ |
| 7 | Green | TX2- |
| 8 | Blue | RX2- |
| 9 | Light gren | GND |
| 10 | Pink | 24V |
| 11 | Orange | RX- |
| 12 | Purple | RX2+ |

### Ethernet

|  |  |  |
| --- | --- | --- |
| Number | Color | Definition |
| 1 | - | - |
| 2 | - | - |
| 3 | Orange+White | TX+ |
| 4 | Orange | TX- |
| 5 | Green+White | RX+ |
| 6 | Blue | TX2+ |
| 7 | Blue+White | TX2- |
| 8 | Brown | RX2- |
| 9 | - | - |
| 10 | - | - |
| 11 | Green | RX- |
| 12 | Brown+White | RX2+ |

## 2.5 Installation Steps for Cables

The pass through for official cables is located on the back of the robot. For ease of operation, the aviation plug cover can be removed before installing the cables. Once installed, user should verify that the external power supply button under the cover is turned on, and then install the aviation plug cover in its original position.[figure]

Outline

Hardware Parameters

1 Mechanical Dimensions

1.1 Key Dimensions

1.2 Installation Platform

1.3 Mechanical Interfaces

1.4 Installation Range

1.5 Motion Interference Range

1.6 Body and Joint Coordinate System

1.7 Link Lengths of Body

1.8 Link Lengths of Leg

1.9 Joint Parameters

1.10 Sensor Coordinates

2 Electrical Interface

2.1 Interface Size

2.2 Network Architecture

2.3 Interface Definition

2.4 Cable Definition

72V 5A(56~84V)

24V 3A + Ethernet

Ethernet

2.5 Installation Steps for Cables
